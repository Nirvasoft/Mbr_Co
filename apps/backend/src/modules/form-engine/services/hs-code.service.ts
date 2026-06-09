import * as fs from 'fs';
import * as path from 'path';

// ============================================================
// HS Code Service — static JSON lookup (≈5000 SG tariff codes)
// ============================================================

interface HsCode {
  code:        string;
  description: string;
  chapter:     string;
  section:     string;
  unit?:       string;
}

class HsCodeService {
  private codes: HsCode[] = [];
  private loaded = false;

  private load() {
    if (this.loaded) return;
    const filePath = path.join(__dirname, '../seeds/hs-codes.json');
    try {
      const raw = fs.readFileSync(filePath, 'utf-8');
      this.codes = JSON.parse(raw);
      this.loaded = true;
    } catch {
      this.codes = this.getFallbackCodes();
      this.loaded = true;
    }
  }

  /** Search HS codes by query string */
  search(query: string, limit = 20): HsCode[] {
    this.load();
    if (!query || query.length < 2) return this.codes.slice(0, limit);
    const q = query.toLowerCase().replace(/\./g, '');
    return this.codes
      .filter(c =>
        c.code.replace(/\./g, '').startsWith(q) ||
        c.description.toLowerCase().includes(q) ||
        c.chapter.toLowerCase().includes(q),
      )
      .slice(0, limit);
  }

  /** Get exact HS code details */
  getByCode(code: string): HsCode | null {
    this.load();
    return this.codes.find(c => c.code === code || c.code.replace(/\./g, '') === code.replace(/\./g, '')) ?? null;
  }

  /** Get all chapters with section info */
  getChapters(): { chapter: string; description: string; section: string }[] {
    this.load();
    const seen = new Set<string>();
    const chapters: { chapter: string; description: string; section: string }[] = [];
    for (const c of this.codes) {
      if (!seen.has(c.chapter)) {
        seen.add(c.chapter);
        chapters.push({ chapter: c.chapter, description: c.section, section: c.section });
      }
    }
    return chapters;
  }

  /** Fallback small dataset if hs-codes.json is missing */
  private getFallbackCodes(): HsCode[] {
    return [
      { code: '0101.21', chapter: '01', section: 'Live Animals', description: 'Pure-bred breeding horses', unit: 'head' },
      { code: '0201.10', chapter: '02', section: 'Meat', description: 'Carcasses and half-carcasses of bovine animals, fresh or chilled', unit: 'kg' },
      { code: '0901.11', chapter: '09', section: 'Coffee, Tea, Spices', description: 'Coffee, not roasted, not decaffeinated', unit: 'kg' },
      { code: '2709.00', chapter: '27', section: 'Mineral products', description: 'Petroleum oils and oils obtained from bituminous minerals, crude', unit: 'l' },
      { code: '6110.20', chapter: '61', section: 'Clothing', description: 'Jerseys, pullovers of cotton, knitted or crocheted', unit: 'pcs' },
      { code: '8471.30', chapter: '84', section: 'Machinery', description: 'Portable digital automatic data processing machines', unit: 'pcs' },
      { code: '8517.12', chapter: '85', section: 'Electronic equipment', description: 'Telephones for cellular networks or wireless networks', unit: 'pcs' },
      { code: '9403.10', chapter: '94', section: 'Furniture', description: 'Metal furniture of a kind used in offices', unit: 'pcs' },
    ];
  }
}

export const hsCodeService = new HsCodeService();
