"""Writes odd_lookups.ttf: a font whose features use every lookup type and format that shaping supports.

Usage: odd_lookups_font.py OUT
"""
import sys

from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.fontBuilder import FontBuilder
from fontTools.otlLib import builder as otl
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib.tables import otTables as ot

LETTERS = [chr(c) for c in range(ord("a"), ord("z") + 1)]
MARKS = {"acute": 0x301, "grave": 0x300, "macron": 0x304, "dotbelow": 0x323, "ogonek": 0x328}
EXTRA = ["f_i", "f_f", "f_f_i", "c_t", "s_t", "acute_grave", "a.alt", "b.alt", "c.alt", "d.alt", "e.alt", "p1", "p2", "p3", "eacute"]
ORDER = [".notdef", "space", *LETTERS, *MARKS, *EXTRA]

FEATURES = """
languagesystem DFLT dflt;
languagesystem latn dflt;
@marks = [acute grave macron dotbelow ogonek acute_grave];
@top = [acute grave macron acute_grave];
@low = [dotbelow ogonek];
table GDEF {
    GlyphClassDef [a-z a.alt b.alt c.alt d.alt e.alt p1 p2 p3 eacute], [f_i f_f f_f_i c_t s_t], @marks, ;
} GDEF;

markClass [acute grave] <anchor (wght=400:100 wght=900:130) 500> @TOP;
markClass [macron acute_grave] <anchor 120 510> @TOP;
markClass [dotbelow] <anchor 90 -10> @LOW;
markClass [ogonek] <anchor 95 0> @LOW;

lookup toalt { sub a by a.alt; sub b by b.alt; sub c by c.alt; } toalt;
lookup shift { sub [a b c d e] by [b c d e a]; } shift;
lookup split { sub p by p1 p2 p3; sub q by p1 p2; } split;
lookup vanish { sub x by NULL; } vanish;
lookup joinct { sub c t by c_t; } joinct;
lookup growv { sub v by a b c; } growv;
lookup inner { sub a' lookup shift b' lookup toalt; } inner;

feature ccmp {
    lookup ccmp1 { sub acute grave by acute_grave; } ccmp1;
    lookup ccmp2 { sub p by p1 p2 p3; sub q by p1 p2; } ccmp2;
    lookup ccmp3 { sub y x' lookup vanish; } ccmp3;
} ccmp;
feature rlig {
    lookup rl { lookupflag IgnoreMarks; sub f f i by f_f_i; sub f i by f_i; sub f f by f_f; } rl;
} rlig;
feature liga {
    lookup li { lookupflag MarkAttachmentType @low; sub s t by s_t; } li;
    lookup ctx { sub [k l]' lookup shift a' lookup shift b' lookup toalt; } ctx;
    lookup chain { ignore sub n a' b; sub [m n] a' lookup inner b' [c d]; sub z a' lookup shift [a b c]' lookup joinct t' z; } chain;
    lookup grow { sub u' lookup shift v' lookup growv w' lookup shift a' lookup shift; } grow;
} liga;
feature calt {
    lookup alt { sub e from [e.alt a.alt]; } alt;
    lookup rev { rsub [g h] d' by d.alt; rsub d' d.alt by d.alt; } rev;
    lookup filtered { lookupflag UseMarkFilteringSet [acute]; sub r a' b by a.alt; } filtered;
} calt;
feature kern {
    lookup pairs {
        pos a v -30; pos a w (wght=400:-40 wght=900:-75);
        pos v <5 6 (wght=400:-20 wght=900:10) 0> a <3 4 -7 0>;
        subtable;
        pos [t v w y] [a e o u] (wght=400:-50 wght=900:-83);
        pos [t v] [i j] <-11 0 -22 0> ;
        pos [r] [acute grave] -44;
    } pairs;
    lookup single { pos g <1 2 3 0>; pos [h i] <0 (wght=400:20 wght=900:37) 0 0>; } single;
    lookup singles { pos j 10; pos k 20; pos l -30; } singles;
    lookup nudge { pos o 100; } nudge;
    lookup around { lookupflag IgnoreMarks; pos m o' lookup nudge n; pos o' lookup nudge o' lookup nudge s; } around;
} kern;
feature mark {
    lookup base1 { pos base [a-z a.alt b.alt c.alt d.alt e.alt] <anchor (wght=400:250 wght=900:280) 520> mark @TOP <anchor 240 -5> mark @LOW;
        pos base [p1 p2 p3 eacute] <anchor 200 530> mark @TOP; } base1;
    lookup lig1 {
        pos ligature [f_i f_f s_t c_t] <anchor 150 700> mark @TOP <anchor 140 -20> mark @LOW ligComponent <anchor 450 710> mark @TOP <anchor NULL> mark @LOW;
        pos ligature f_f_i <anchor 150 700> mark @TOP ligComponent <anchor 350 700> mark @TOP ligComponent <anchor (wght=400:550 wght=900:600) 705> mark @TOP <anchor 540 -20> mark @LOW;
    } lig1;
} mark;
feature mkmk {
    lookup mm { lookupflag MarkAttachmentType @top; pos mark [acute grave macron acute_grave] <anchor 110 760> mark @TOP; } mm;
    lookup ml { lookupflag UseMarkFilteringSet @low; pos mark [dotbelow ogonek] <anchor 90 -200> mark @LOW; } ml;
} mkmk;
"""


def box(width, height):
    pen = TTGlyphPen(None)
    pen.moveTo((20, 0))
    pen.lineTo((20, height))
    pen.lineTo((width - 20, height))
    pen.lineTo((width - 20, 0))
    pen.closePath()
    return pen.glyph()


def rule(prefix, glyphs, suffix, lookups):
    return otl.ChainContextualRule(prefix, glyphs, suffix, lookups)


def add_contexts(font):
    """Adds contextual lookups of formats 1 to 3 to `clig` and `kern`, which feaLib doesn't choose by itself."""
    glyph_map = font.getReverseGlyphMap()
    for tag, chain_type, plain_type, feature, target in (("GSUB", 6, 5, "calt", "shift"), ("GPOS", 8, 7, "kern", "nudge")):
        table = font[tag].table
        lookups = table.LookupList.Lookup
        if tag == "GSUB":
            sub = ot.SingleSubst()
            sub.mapping = {"o": "e", "s": "t", "t": "s"}
        else:
            sub = otl.buildSinglePosSubtable({"s": otl.buildValue({"XAdvance": 17}), "t": otl.buildValue({"YPlacement": 9})}, glyph_map)
        lookups.append(otl.buildLookup([sub]))
        nested = len(lookups) - 1

        class Nested:
            lookup_index = nested

        added = []
        for chained in (True, False):
            for format in (1, 2, 3):
                lead = "wxy"[format - 1]
                made = (otl.ChainContextSubstBuilder if tag == "GSUB" else otl.ChainContextPosBuilder)(font, None)
                around = ([[lead]], [["j"]]) if chained else ([], [])
                first = {lead} if not chained else {"s"}
                if format == 1:
                    rules = [rule(around[0], [first, {"t"}, {"s"}], around[1], [None, [Nested], [Nested]]),
                             rule(around[0], [first, {"s"}], around[1], [[Nested], [Nested]])]
                    if not chained: rules = [rule([], [{lead}, {"t"}, {"s"}], [], [None, [Nested], [Nested]]), rule([], [{lead}, {"s"}], [], [None, [Nested]])]
                else:
                    middle = {"s", "t"}
                    rules = [rule([set(g) for g in around[0]], [middle if chained else {lead}, middle, middle], [set(g) for g in around[1]], [[Nested], None, [Nested]])]
                made.rules = rules
                ruleset = made.rulesets()[0]
                if format == 3:
                    subtable = made.buildFormat3Subtable(rules[0], chained)
                elif format == 1:
                    subtable = made.buildFormat1Subtable(ruleset, chained)
                else:
                    subtable = made.buildFormat2Subtable(ruleset, ruleset.format2ClassDefs(), chained)
                lookup = ot.Lookup()
                lookup.LookupType, lookup.LookupFlag, lookup.SubTable, lookup.SubTableCount = (chain_type if chained else plain_type), 0, [subtable], 1
                if format == 1:
                    wrapper = (ot.ExtensionSubst if tag == "GSUB" else ot.ExtensionPos)()
                    wrapper.Format, wrapper.ExtSubTable = 1, subtable
                    lookup.LookupType, lookup.SubTable = (7 if tag == "GSUB" else 9), [wrapper]
                lookups.append(lookup)
                added.append(len(lookups) - 1)
        table.LookupList.LookupCount = len(lookups)
        for record in table.FeatureList.FeatureRecord:
            if record.FeatureTag == feature:
                record.Feature.LookupListIndex = sorted(record.Feature.LookupListIndex + added)
                record.Feature.LookupCount = len(record.Feature.LookupListIndex)


def kern_unlisted(font):
    """Makes `r` kern with every glyph that has no class of its own, for which the feature syntax has no words."""
    for lookup in font["GPOS"].table.LookupList.Lookup:
        for subtable in lookup.SubTable:
            if lookup.LookupType == 2 and subtable.Format == 2 and "r" in subtable.Coverage.glyphs:
                record = subtable.Class1Record[subtable.ClassDef1.classDefs.get("r", 0)].Class2Record[0]
                record.Value1 = otl.buildValue({"XAdvance": -8})
                return
    raise ValueError("no pair classes for r")


def require_feature(font):
    """Gives Latin a required feature that turns `h` into `i`, whatever features are asked for."""
    table = font["GSUB"].table
    sub = ot.SingleSubst()
    sub.mapping = {"h": "i"}
    table.LookupList.Lookup.append(otl.buildLookup([sub]))
    table.LookupList.LookupCount += 1
    record = ot.FeatureRecord()
    record.FeatureTag, record.Feature = "test", ot.Feature()
    record.Feature.FeatureParams = None
    record.Feature.LookupListIndex, record.Feature.LookupCount = [table.LookupList.LookupCount - 1], 1
    table.FeatureList.FeatureRecord.append(record)
    table.FeatureList.FeatureCount += 1
    for script in table.ScriptList.ScriptRecord:
        if script.ScriptTag == "latn":
            script.Script.DefaultLangSys.ReqFeatureIndex = table.FeatureList.FeatureCount - 1


def main(out):
    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder(ORDER)
    cmap = {0x20: "space", 0xE9: "eacute", **{ord(c): c for c in LETTERS}, **{u: n for n, u in MARKS.items()}}
    fb.setupCharacterMap(cmap)
    fb.setupGlyf({name: box(300 + i * 7, 500) for i, name in enumerate(ORDER)})
    fb.setupHorizontalMetrics({name: (300 + i * 7, 20) for i, name in enumerate(ORDER)})
    fb.setupHorizontalHeader(ascent=800, descent=-200)
    fb.setupNameTable({"familyName": "Lookups", "styleName": "Regular"})
    fb.setupOS2()
    fb.setupPost(keepGlyphNames=False)
    fb.setupFvar([("wght", 400, 400, 900, "Weight")], [])
    addOpenTypeFeaturesFromString(fb.font, FEATURES)
    add_contexts(fb.font)
    kern_unlisted(fb.font)
    require_feature(fb.font)
    fb.save(out)


main(sys.argv[1])
