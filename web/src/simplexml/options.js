// Settings offered by the designer, per display type: [Simple XML name, label, nature or choices].
import { tr } from '../i18n.js';

export const TYPES = { chart: tr('Chart'), table: tr('Table'), single: tr('Single value'), event: tr('Events'), map: tr('Map'), html: tr('Text (HTML)') };
export const INPUT_TYPES = { time: tr('Time range'), dropdown: tr('Dropdown'), text: tr('Text'), multiselect: tr('Multiselect'), radio: tr('Radio buttons'), checkbox: tr('Checkboxes'), link: tr('Links') };

const YES = 'bool';
const SIZE = [['height', tr('Height (pixels)'), 'number']];
const TRELLIS = [
  ['trellis.enabled', tr('Small multiples (trellis)'), YES],
  ['trellis.splitBy', tr('Split by'), 'text'],
  ['trellis.size', tr('Size'), { small: tr('Small'), medium: tr('Medium'), large: tr('Large') }],
];

export const OPTIONS = {
  chart: [
    ['charting.chart', tr('Chart type'), { column: tr('Columns'), bar: tr('Bars'), line: tr('Lines'), area: tr('Areas'), pie: tr('Pie'), scatter: tr('Scatter'), bubble: tr('Bubbles'), radialGauge: tr('Radial gauge'), fillerGauge: tr('Filler gauge'), markerGauge: tr('Marker gauge') }],
    ['charting.chart.stackMode', tr('Stacking'), { default: tr('None'), stacked: tr('Stacked'), stacked100: tr('Stacked to 100%') }],
    ['charting.legend.placement', tr('Legend'), { right: tr('Right'), bottom: tr('Bottom'), top: tr('Top'), left: tr('Left'), none: tr('None') }],
    ['charting.axisTitleX.text', tr('X axis title'), 'text'],
    ['charting.axisTitleY.text', tr('Y axis title'), 'text'],
    ['charting.axisY.minimumNumber', tr('Y axis minimum'), 'number'],
    ['charting.axisY.maximumNumber', tr('Y axis maximum'), 'number'],
    ['charting.axisY.scale', tr('Y axis scale'), { linear: tr('Linear'), log: tr('Logarithmic') }],
    ['charting.chart.overlayFields', tr('Fields drawn as lines'), 'text'],
    ['charting.axisY2.enabled', tr('Second Y axis'), YES],
    ['charting.chart.nullValueMode', tr('Missing values'), { gaps: tr('Gap'), zero: tr('Zero'), connect: tr('Connect') }],
    ['charting.chart.showDataLabels', tr('Data labels'), { none: tr('None'), all: tr('All'), minmax: tr('Minimum and maximum') }],
    ['charting.fieldColors', tr('Colors by series'), 'text', '{"web-01": 0x257de0}'],
    ...SIZE, ...TRELLIS,
  ],
  table: [
    ['count', tr('Rows per page'), 'number'],
    ['rowNumbers', tr('Row numbers'), YES],
    ['wrap', tr('Wrap text'), YES],
    ['totalsRow', tr('Totals row'), YES],
    ['percentagesRow', tr('Percentages row'), YES],
    ['dataOverlayMode', tr('Data overlay'), { none: tr('None'), heatmap: tr('Heat map'), highlow: tr('High and low values') }],
  ],
  single: [
    ['unit', tr('Unit'), 'text'],
    ['unitPosition', tr('Unit position'), { after: tr('After'), before: tr('Before') }],
    ['beforeLabel', tr('Text before'), 'text'],
    ['afterLabel', tr('Text after'), 'text'],
    ['underLabel', tr('Text below'), 'text'],
    ['numberPrecision', tr('Precision'), { 0: '0', '0.0': '0.0', '0.00': '0.00', '0.000': '0.000' }],
    ['useThousandSeparators', tr('Thousands separators'), YES],
    ['showSparkline', tr('Sparkline'), YES],
    ['showTrendIndicator', tr('Trend'), YES],
    ['trendInterval', tr('Trend compared to'), 'text', '-24h'],
    ['trendDisplayMode', tr('Trend shown as'), { absolute: tr('Absolute'), percent: tr('Percent') }],
    ['trendColorInterpretation', tr('A rise is'), { standard: tr('Good'), inverse: tr('Bad') }],
    ['useColors', tr('Color by range'), YES],
    ['colorBy', tr('Color from'), { value: tr('Value'), trend: tr('Trend') }],
    ['colorMode', tr('Color applied to'), { none: tr('Text'), block: tr('Background') }],
    ['rangeValues', tr('Range limits'), 'text', '[0,30,70,100]'],
    ['rangeColors', tr('Range colors'), 'text', '["0x53a051","0x0877a6","0xf8be34","0xf1813f","0xdc4e41"]'],
    ...SIZE, ...TRELLIS,
  ],
  event: [['count', tr('Events shown'), 'number']],
  map: [...SIZE],
};

/** Tokens supplied by a click, depending on the display. */
export const CLICK = {
  chart: ['click.name', 'click.value', 'click.name2', 'click.value2', 'row.<field>', 'earliest', 'latest'],
  table: ['click.name', 'click.value', 'click.name2', 'click.value2', 'row.<field>', 'earliest', 'latest'],
  single: ['click.name', 'click.value', 'click.value2', 'row.<field>', 'earliest', 'latest'],
  event: ['click.value', 'row.<field>', 'earliest', 'latest'],
  map: ['click.name', 'click.value', 'click.name2', 'click.value2', 'row.<field>'],
};
