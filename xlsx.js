// Gera e baixa um arquivo .xlsx (Excel) sem dependências: XML do Office Open + ZIP sem compressão.
// abas: [{ nome, colunas: [{ titulo, larg, moeda }], linhas: [[valor, ...]] }]
import { state, nomePessoa, REC, mesAtual, somaMes, nomeMes, valorNoMes, fimEfetivo } from './dados.js';

const xe = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
  .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
const colL = i => { let s = ''; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };

function planilha({ colunas, linhas }) {
  const cel = (v, r, c, st) => {
    const ref = colL(c) + r;
    if (v === null || v === undefined || v === '') return '';
    if (typeof v === 'number') return `<c r="${ref}" s="${st}"><v>${v}</v></c>`;
    return `<c r="${ref}" t="inlineStr" s="${st}"><is><t xml:space="preserve">${xe(v)}</t></is></c>`;
  };
  const cab = `<row r="1">${colunas.map((c, i) => cel(c.titulo, 1, i, 1)).join('')}</row>`;
  const rows = linhas.map((l, j) => `<row r="${j + 2}">${l.map((v, i) => cel(v, j + 2, i, colunas[i]?.moeda ? 2 : 0)).join('')}</row>`).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<cols>${colunas.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.larg || 14}" customWidth="1"/>`).join('')}</cols>
<sheetData>${cab}${rows}</sheetData>${linhas.length ? `<autoFilter ref="A1:${colL(colunas.length - 1)}${linhas.length + 1}"/>` : ''}</worksheet>`;
}

function arquivos(abas) {
  const n = abas.length, r = Array.from({ length: n }, (_, i) => i + 1);
  return {
    '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
${r.map(i => `<Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    '_rels/.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>
${abas.map((a, i) => `<sheet name="${xe(a.nome.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${r.map(i => `<Relationship Id="rId${i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i}.xml"/>`).join('')}
<Relationship Id="rId${n + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    ...Object.fromEntries(abas.map((a, i) => [`xl/worksheets/sheet${i + 1}.xml`, planilha(a)])),
  };
}

/* ---------- ZIP (método "stored") ---------- */
const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = b => { let c = 0xFFFFFFFF; for (const x of b) c = CRC[(c ^ x) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
export function zip(files) {
  const enc = new TextEncoder(), partes = [], central = [];
  const d = new Date(), dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)), dd = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate());
  let off = 0;
  for (const [nome, txt] of Object.entries(files)) {
    const n = enc.encode(nome), dados = enc.encode(txt), crc = crc32(dados);
    const h = new DataView(new ArrayBuffer(30));
    [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, dt, 2], [12, dd, 2], [14, crc, 4], [18, dados.length, 4], [22, dados.length, 4], [26, n.length, 2], [28, 0, 2]]
      .forEach(([o, v, s]) => s === 4 ? h.setUint32(o, v, true) : h.setUint16(o, v, true));
    const c = new DataView(new ArrayBuffer(46));
    [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, dt, 2], [14, dd, 2], [16, crc, 4], [20, dados.length, 4], [24, dados.length, 4], [28, n.length, 2], [42, off, 4]]
      .forEach(([o, v, s]) => s === 4 ? c.setUint32(o, v, true) : c.setUint16(o, v, true));
    partes.push(h, n, dados); central.push(c, n);
    off += 30 + n.length + dados.length;
  }
  const tamC = central.reduce((s, x) => s + x.byteLength, 0), fim = new DataView(new ArrayBuffer(22)), qt = Object.keys(files).length;
  [[0, 0x06054b50, 4], [8, qt, 2], [10, qt, 2], [12, tamC, 4], [16, off, 4]].forEach(([o, v, s]) => s === 4 ? fim.setUint32(o, v, true) : fim.setUint16(o, v, true));
  return new Blob([...partes, ...central, fim], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

export function baixarXlsx(nomeArq, abas) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(zip(arquivos(abas))); a.download = nomeArq;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

/* ---------- exportação dos dados do grupo ---------- */
const reais = c => Math.round(c || 0) / 100;
const mesTxt = m => m ? nomeMes(m, true) : '';

export function exportarExcel(grupoNome) {
  const itens = [...state.itens].sort((a, b) => (a.tipo || '').localeCompare(b.tipo || '') || (a.categoria || '').localeCompare(b.categoria || '') || (a.descricao || '').localeCompare(b.descricao || ''));
  const tipoTxt = t => t === 'receita' ? 'Receita' : 'Despesa';
  const hoje = mesAtual(), meses = Array.from({ length: 12 }, (_, k) => somaMes(hoje, k));

  const cadastro = {
    nome: 'Cadastro',
    colunas: [{ titulo: 'Tipo', larg: 10 }, { titulo: 'Descrição', larg: 30 }, { titulo: 'Categoria', larg: 18 }, { titulo: 'Pessoa', larg: 14 },
      { titulo: 'Valor (R$)', larg: 13, moeda: true }, { titulo: 'Recorrência', larg: 12 }, { titulo: 'Parcelas', larg: 9 }, { titulo: 'Dia', larg: 6 },
      { titulo: 'Início', larg: 11 }, { titulo: 'Fim', larg: 11 }, { titulo: 'Ativo', larg: 7 }],
    linhas: itens.map(it => {
      const r = it.rec || {};
      return [tipoTxt(it.tipo), it.descricao, it.categoria || '', nomePessoa(it.pessoa), reais(it.valor), REC[r.tipo] || REC.mensal,
        r.tipo === 'parcelas' ? r.parcelas : '', r.dia || '', mesTxt(r.inicio), mesTxt(fimEfetivo(it)), it.ativo === false ? 'Não' : 'Sim'];
    }),
  };

  // valor de cada item em cada um dos próximos 12 meses
  const porMes = {
    nome: 'Próximos 12 meses',
    colunas: [{ titulo: 'Tipo', larg: 10 }, { titulo: 'Descrição', larg: 30 }, { titulo: 'Categoria', larg: 18 }, { titulo: 'Pessoa', larg: 14 },
      ...meses.map(m => ({ titulo: nomeMes(m), larg: 11, moeda: true }))],
    linhas: itens.filter(it => meses.some(m => valorNoMes(it, m)))
      .map(it => [tipoTxt(it.tipo), it.descricao, it.categoria || '', nomePessoa(it.pessoa), ...meses.map(m => reais(valorNoMes(it, m)) || '')]),
  };

  let acum = 0;
  const resumo = {
    nome: 'Resumo mensal',
    colunas: [{ titulo: 'Mês', larg: 11 }, { titulo: 'Receitas', larg: 14, moeda: true }, { titulo: 'Despesas', larg: 14, moeda: true },
      { titulo: 'Saldo', larg: 14, moeda: true }, { titulo: 'Acumulado', larg: 14, moeda: true }],
    linhas: meses.map(m => {
      const s = t => itens.filter(it => it.tipo === t).reduce((x, it) => x + valorNoMes(it, m), 0);
      const r = s('receita'), d = s('despesa'); acum += r - d;
      return [nomeMes(m, true), reais(r), reais(d), reais(r - d), reais(acum)];
    }),
  };

  const base = String(grupoNome || 'financas').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'financas';
  baixarXlsx(`${base}-${new Date().toISOString().slice(0, 10)}.xlsx`, [resumo, porMes, cadastro]);
}
