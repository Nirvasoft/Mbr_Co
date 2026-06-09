import { prisma } from '../../../common/prisma/prisma.service';

// ============================================================
// Form Template Seeds — FORM_D and NON_PREFERENTIAL
// ============================================================

const FORM_D_SCHEMA = {
  sections: [
    {
      id: 'exporter_info',
      title: { en: 'Exporter Information', zh: '出口商信息', ms: 'Maklumat Pengeksport' },
      order: 1,
      fields: [
        { key: 'exporter_name',    type: 'TEXT',          label: { en: 'Exporter Name', zh: '出口商名称' },                  required: true,  validation: { maxLength: 200 }, autoFill: 'org.legalName' },
        { key: 'exporter_address', type: 'ADDRESS_BLOCK', label: { en: 'Exporter Address', zh: '出口商地址' },               required: true,  autoFill: 'org.primaryAddress' },
        { key: 'exporter_uen',     type: 'TEXT',          label: { en: 'UEN / Company No.', zh: '统一企业编号' },            required: true,  validation: { maxLength: 20 }, autoFill: 'org.uen' },
        { key: 'exporter_country', type: 'COUNTRY_SELECTOR', label: { en: 'Country of Export', zh: '出口国' },              required: true,  defaultValue: 'SG' },
      ],
    },
    {
      id: 'consignee_info',
      title: { en: 'Consignee Information', zh: '收货人信息' },
      order: 2,
      fields: [
        { key: 'consignee_name',    type: 'TEXT',          label: { en: 'Consignee Name', zh: '收货人名称' },          required: true,  validation: { maxLength: 200 } },
        { key: 'consignee_address', type: 'ADDRESS_BLOCK', label: { en: 'Consignee Address', zh: '收货人地址' },        required: true },
        { key: 'destination_country', type: 'COUNTRY_SELECTOR', label: { en: 'Country of Destination', zh: '目的国' }, required: true },
      ],
    },
    {
      id: 'transport_info',
      title: { en: 'Transport Details', zh: '运输信息' },
      order: 3,
      fields: [
        { key: 'transport_mode', type: 'DROPDOWN', label: { en: 'Mode of Transport', zh: '运输方式' }, required: true, options: [
          { value: 'SEA',    label: 'Sea Freight' },
          { value: 'AIR',    label: 'Air Freight' },
          { value: 'ROAD',   label: 'Road Transport' },
          { value: 'RAIL',   label: 'Rail' },
          { value: 'TRANSIT', label: 'Transit' },
        ]},
        { key: 'vessel_name',     type: 'TEXT', label: { en: 'Vessel / Flight No.', zh: '船名/航班号' }, required: false },
        { key: 'port_of_loading', type: 'TEXT', label: { en: 'Port of Loading', zh: '装载港' },          required: true },
        { key: 'port_of_discharge', type: 'TEXT', label: { en: 'Port of Discharge', zh: '卸货港' },      required: true },
        { key: 'transit_country', type: 'COUNTRY_SELECTOR', label: { en: 'Transit Country', zh: '转口国' }, required: false, isHidden: true },
        { key: 'transit_port',   type: 'TEXT', label: { en: 'Transit Port', zh: '中转港' },               required: false, isHidden: true },
      ],
    },
    {
      id: 'goods_details',
      title: { en: 'Description of Goods', zh: '货物描述' },
      order: 4,
      fields: [
        {
          key: 'goods_table', type: 'TABLE_GRID',
          label: { en: 'Goods', zh: '货物' },
          required: true,
          gridConfig: {
            minRows: 1, maxRows: 20,
            columns: [
              { key: 'item_no',          label: 'Item No.',            type: 'NUMBER',          width: 60,  required: true },
              { key: 'hs_code',          label: 'HS Code',             type: 'HS_CODE_SELECTOR', width: 130, required: true },
              { key: 'description',      label: 'Description of Goods', type: 'TEXTAREA',        width: 240, required: true },
              { key: 'quantity',         label: 'Quantity',            type: 'NUMBER',          width: 90,  required: true },
              { key: 'unit',             label: 'Unit',                type: 'DROPDOWN',        width: 80,  required: true, options: 'UNITS_OF_MEASURE' },
              { key: 'invoice_value',    label: 'Invoice Value',       type: 'NUMBER',          width: 120, required: true },
              { key: 'currency',         label: 'Currency',            type: 'CURRENCY',        width: 80,  required: true },
              { key: 'origin_criterion', label: 'Origin Criterion',    type: 'DROPDOWN',        width: 130, required: true, options: 'ORIGIN_CRITERIA' },
            ],
          },
        },
        { key: 'invoice_no',   type: 'TEXT', label: { en: 'Invoice No.', zh: '发票号' },   required: true,  validation: { maxLength: 50 } },
        { key: 'invoice_date', type: 'DATE', label: { en: 'Invoice Date', zh: '发票日期' }, required: true },
        { key: 'total_value',  type: 'NUMBER', label: { en: 'Total FOB Value', zh: '总FOB价值' }, required: false },
      ],
    },
    {
      id: 'declaration',
      title: { en: 'Declaration', zh: '声明' },
      order: 5,
      fields: [
        {
          key: 'declarant_declaration', type: 'DECLARATION',
          label: { en: 'Exporter Declaration', zh: '出口商声明' },
          content: {
            en: 'The undersigned hereby declares that the above details and statements are correct and that all the goods were produced in Singapore and that they comply with the origin requirements specified for these goods in the ASEAN Trade in Goods Agreement (ATIGA) for goods exported to the destination country.',
            zh: '下署人特此声明，以上详情和陈述均属正确，所有货物均在新加坡生产，并符合东盟货物贸易协定（ATIGA）中针对出口至目的地国家的货物所规定的原产地要求。',
          },
          required: true,
        },
        {
          key: 'signatory_signature', type: 'SIGNATURE',
          label: { en: 'Authorized Signature', zh: '授权签名' },
          required: true,
          signatorySource: 'org.authorizedSignatories',
        },
        { key: 'declaration_place', type: 'TEXT',   label: { en: 'Place', zh: '地点' },             required: true },
        { key: 'declaration_date',  type: 'DATE',   label: { en: 'Date', zh: '日期' },              required: true },
      ],
    },
  ],
  conditionalLogic: [
    {
      id: 'show_transit_fields',
      trigger: { field: 'transport_mode', operator: 'EQUALS', value: 'TRANSIT' },
      actions: [{ type: 'SHOW', targets: ['transit_country', 'transit_port'] }],
    },
  ],
};

const FORM_D_VALIDATION_RULES = [
  {
    id: 'hs_code_required',
    type: 'CROSS_FIELD',
    message: 'Each goods row must have an HS Code for preferential COO',
    rule: '!formData.goods_table || formData.goods_table.every(row => row && row.hs_code)',
  },
  {
    id: 'declaration_required',
    type: 'CROSS_FIELD',
    message: 'Declaration must be accepted before submission',
    rule: 'formData.declarant_declaration === true',
  },
];

const NON_PREFERENTIAL_SCHEMA = {
  sections: [
    {
      id: 'exporter_info',
      title: { en: 'Exporter Information' },
      order: 1,
      fields: [
        { key: 'exporter_name',    type: 'TEXT',          label: { en: 'Exporter Name' },          required: true, autoFill: 'org.legalName' },
        { key: 'exporter_address', type: 'ADDRESS_BLOCK', label: { en: 'Exporter Address' },        required: true, autoFill: 'org.primaryAddress' },
        { key: 'exporter_uen',     type: 'TEXT',          label: { en: 'UEN / Company No.' },        required: true, autoFill: 'org.uen' },
      ],
    },
    {
      id: 'consignee_info',
      title: { en: 'Consignee / Importer Information' },
      order: 2,
      fields: [
        { key: 'consignee_name',     type: 'TEXT',          label: { en: 'Consignee Name' },        required: true },
        { key: 'consignee_address',  type: 'ADDRESS_BLOCK', label: { en: 'Consignee Address' },     required: true },
        { key: 'destination_country', type: 'COUNTRY_SELECTOR', label: { en: 'Country of Destination' }, required: true },
      ],
    },
    {
      id: 'goods_details',
      title: { en: 'Description of Goods' },
      order: 3,
      fields: [
        {
          key: 'goods_table', type: 'TABLE_GRID', label: { en: 'Goods' }, required: true,
          gridConfig: {
            minRows: 1, maxRows: 50,
            columns: [
              { key: 'item_no',     label: 'Item No.',              type: 'NUMBER',  width: 60,  required: true },
              { key: 'hs_code',     label: 'HS Code',               type: 'HS_CODE_SELECTOR', width: 130, required: false },
              { key: 'description', label: 'Description of Goods',  type: 'TEXTAREA', width: 280, required: true },
              { key: 'quantity',    label: 'Quantity & Unit',        type: 'NUMBER',  width: 90,  required: true },
              { key: 'unit',        label: 'Unit',                  type: 'DROPDOWN', width: 80, required: true, options: 'UNITS_OF_MEASURE' },
              { key: 'invoice_value', label: 'Invoice Value',       type: 'NUMBER',  width: 120, required: true },
              { key: 'currency',    label: 'Currency',               type: 'CURRENCY', width: 80, required: true },
            ],
          },
        },
        { key: 'invoice_no',   type: 'TEXT',   label: { en: 'Invoice No.' },   required: true },
        { key: 'invoice_date', type: 'DATE',   label: { en: 'Invoice Date' },  required: true },
        { key: 'country_of_origin', type: 'COUNTRY_SELECTOR', label: { en: 'Country of Origin' }, required: true, defaultValue: 'SG' },
      ],
    },
    {
      id: 'certification',
      title: { en: 'Certification' },
      order: 4,
      fields: [
        { key: 'cert_declaration', type: 'DECLARATION',
          label: { en: 'Chamber Certification' },
          content: {
            en: 'The Singapore International Chamber of Commerce (SICC) hereby certifies that the goods described herein are of Singapore origin and that the above particulars are true and correct.',
          },
          required: true,
        },
        { key: 'signatory_signature', type: 'SIGNATURE', label: { en: 'Authorized Signature' }, required: true },
        { key: 'declaration_date',    type: 'DATE',      label: { en: 'Date' },                   required: true },
      ],
    },
  ],
  conditionalLogic: [],
};

export async function seedFormTemplates(tenantId: string, adminId: string) {
  // FORM_D
  const existingFormD = await prisma.formTemplate.findFirst({ where: { tenantId, code: 'FORM_D', version: 1 } });
  if (!existingFormD) {
    await prisma.formTemplate.create({
      data: {
        tenantId,
        code: 'FORM_D',
        cooType: 'FORM_D',
        name: 'ASEAN Form D — Certificate of Origin',
        description: 'Preferential Certificate of Origin under ASEAN Trade in Goods Agreement (ATIGA)',
        version: 1,
        status: 'PUBLISHED',
        schema: FORM_D_SCHEMA as any,
        uiSchema: { theme: 'default', showSectionNumbers: true } as any,
        validationRules: FORM_D_VALIDATION_RULES as any,
        i18nKeys: { supportedLanguages: ['en', 'zh', 'ms', 'th'] } as any,
        isDefault: true,
        publishedAt: new Date(),
        publishedBy: adminId,
      },
    });
    console.log('[Seed] FORM_D template created ✅');
  }

  // NON_PREFERENTIAL
  const existingNP = await prisma.formTemplate.findFirst({ where: { tenantId, code: 'NON_PREFERENTIAL', version: 1 } });
  if (!existingNP) {
    await prisma.formTemplate.create({
      data: {
        tenantId,
        code: 'NON_PREFERENTIAL',
        cooType: 'NON_PREFERENTIAL',
        name: 'Non-Preferential Certificate of Origin',
        description: 'Standard non-preferential COO for commercial purposes',
        version: 1,
        status: 'PUBLISHED',
        schema: NON_PREFERENTIAL_SCHEMA as any,
        uiSchema: { theme: 'default', showSectionNumbers: true } as any,
        validationRules: [] as any,
        isDefault: false,
        publishedAt: new Date(),
        publishedBy: adminId,
      },
    });
    console.log('[Seed] NON_PREFERENTIAL template created ✅');
  }
}
