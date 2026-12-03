"""Compile exact English text and accessible labels for the static site."""
from html.parser import HTMLParser
from pathlib import Path
import json
import re
import sys

HAN = re.compile(r"[\u3400-\u9fff]")
ATTRIBUTES = {"aria-label", "alt", "title", "data-chapter", "data-label", "content"}
VOID = set("area base br col embed hr img input link meta param source track wbr".split())


class PageStrings(HTMLParser):
    def __init__(self):
        super().__init__()
        self.stack = []
        self.strings = set()

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        for name, value in attrs:
            if name in ATTRIBUTES and value and HAN.search(value):
                self.strings.add(value)
        if tag not in VOID:
            classes = attributes.get("class", "").split()
            skip = tag in {"style", "script", "svg"} or "rail-characters" in classes or attributes.get("translate") == "no"
            self.stack.append((tag, skip or (bool(self.stack) and self.stack[-1][1])))

    def handle_endtag(self, tag):
        if self.stack and self.stack[-1][0] == tag:
            self.stack.pop()

    def handle_data(self, value):
        text = value.strip()
        if (HAN.search(text) or text in {"。", "、"}) and not (self.stack and self.stack[-1][1]):
            self.strings.add(text)


class English:
    def __init__(self, data, profile):
        self.missing = set()
        self.terms = {}
        for name in ("content-en", "interface-en"):
            self.terms.update(json.loads((data / (name + ".json")).read_text(encoding="utf8")))
        chinese, english = profile["name"], profile["enFirst"] + " " + profile["enLast"]
        self.terms.update({
            chinese: english,
            chinese + "，返回首页": english + ", home",
            chinese + "个人学术网站，冰蓝色雾光下的斜拉桥": english + "’s academic website, with a cable-stayed bridge in blue mist",
            f'{chinese} {english} · {profile["university"]} · {profile["field"]}':
                f'{english} · {self.terms[profile["university"]]} · {self.terms[profile["field"]]}',
            "中国交通运输协会": self.terms.get("中国交通运输协会", "China Communications and Transportation Association").rstrip() + " ",
        })
        self.person = english
        journals = json.loads((data / "journal-quartiles.json").read_text(encoding="utf8"))["journals"]
        papers = json.loads((data / "publications.json").read_text(encoding="utf8"))
        first = [p for p in papers if p["role"] == "first"]
        def same_cohort(rows):
            cas = {p["id"] for p in rows if p["cas"] == 1}
            q1 = {p["id"] for p in rows if journals.get(p["venue"], {}).get("quartile") == "Q1"}
            return bool(cas) and cas == q1
        self.first_q1 = same_cohort([p for p in first if p["status"] == "published"])
        if self.first_q1:
            self.terms["已发表一作 · 中科院一区"] = "First-author papers in JCR Q1 journals"
        if same_cohort([p for p in first if p["status"] != "published"]):
            self.terms["在审一作 · 中科院一区"] = "Under review at JCR Q1 journals · first author"

    def __call__(self, value):
        if value in self.terms:
            return self.terms[value]
        if not HAN.search(value):
            return value
        tr = self.__call__
        if value.startswith("· "):
            return "· " + tr(value[2:])
        match = lambda pattern: re.fullmatch(pattern, value)
        if m := match(r"预计 (\d{4})\.(\d+) 毕业"):
            from calendar import month_abbr
            return f"Expected graduation · {month_abbr[int(m[2])]} {m[1]}"
        if m := match(r"(\d+) 篇已发表，其中第一作者 (\d+) 篇、第二作者 (\d+) 篇、其他合著 (\d+) 篇。"):
            return f"Of {m[1]} published papers, I am first author on {m[2]}, second author on {m[3]}, and a contributing author on {m[4]} others."
        if m := match(r"(\d+) 篇均以第一作者身份发表在中科院一区期刊，涉及养护决策、桥检报告学习与桥梁状态评估。"):
            if self.first_q1:
                return f"These {m[1]} first-author papers were published in journals ranked Q1 in the 2025 JIF quartiles. They cover maintenance decisions, inspection reports and bridge condition assessment."
            return f"These {m[1]} first-author papers appear in journals ranked in Zone 1 by the Chinese Academy of Sciences. They cover maintenance decisions, inspection reports and bridge condition assessment."
        if m := match(r"(\d+) 篇第一作者论文发表于 (\d+) 本期刊，主简历所列的期刊 IF 为 ([\d.、]+)。"):
            factors = " and ".join(m[3].split("、"))
            return f"These {m[1]} first-author papers appeared in {m[2]} journals with impact factors of {factors}."
        if m := match(r"(\d+) 篇第一作者稿件处于第二轮审稿。在审稿件单独统计，分区和 IF 对应投稿期刊。"):
            return f"These {m[1]} first-author manuscripts are in a second round of review. The rankings and impact factors refer to the journals considering them."
        if m := match(r"(\d+) 篇已发表论文列有期刊 IF，同一期刊发表多篇时按篇计入。"):
            return f"The CV lists journal impact factors for {m[1]} published papers. Each paper contributes its journal’s IF to the total."
        if m := match(r"(\d+) 篇 × ([\d.]+) = ([\d.]+)\s*·\s*论文"):
            plural = "paper" if m[1] == "1" else "papers"
            return f"{m[1]} {plural} × {m[2]} = {m[3]} · " + ("Paper" if m[1] == "1" else "Papers")
        if m := match(r".+?在 (\d+) 项中国授权发明专利中列第二发明人。"):
            return f"{self.person} is the second-listed inventor on {m[1]} granted Chinese invention patents."
        if m := match(r"(\d+) 项国家级（参与） \+ (\d+) 项省部级（主研）。"):
            return f"I contributed to {m[1]} national projects and served as a core researcher on {m[2]} provincial projects."
        if m := match(r"(\d{4}) 年 (\d+) 月获评(.+)。"):
            from calendar import month_name
            return f"Awarded the {tr(m[3])} in {month_name[int(m[2])]} {m[1]}."
        if m := match(r"协助指导 (\d+) 名硕士研究生，课题涵盖以下方向。"):
            return f"I helped supervise {m[1]} master’s students working on the following topics."
        if m := match(r"支撑创新点 (\d+)，"):
            return f"Supporting innovation {m[1]} through "
        if m := match(r"奖励申报 · (\d+) 年度"):
            return f"Award application · {m[1]}"
        if m := match(r"(\d{4}) 年度博士研究生"):
            return f"Doctoral award · {m[1]}"
        if m := match(r"(\d{4}) 年度"):
            return m[1]
        if m := match(r"(\d{4}) 年授权"):
            return "Granted in " + m[1]
        if m := match(r"(\d+) 篇"):
            return m[1] + (" paper" if m[1] == "1" else " papers")
        if m := match(r"(.+)的明细"):
            return "Supporting records · " + tr(m[1])
        if m := match(r"探索(.+)"):
            return "Explore " + tr(m[1])
        if m := match(r"(.+)（新窗口）"):
            return tr(m[1]) + " (opens in a new tab)"
        if m := match(r"(.+)，(.+)的原创示意"):
            return f"Illustration of {tr(m[2])}, {tr(m[1])}"
        if m := match(r"(.+)，(\d{4}) 至 (\d{4})，(.+)"):
            return f"{tr(m[1])}, {m[2]}–{m[3]}, {tr(m[4])}"
        if m := match(r"(.+?)，(.+)，查看详情"):
            count = re.fullmatch(r"(>?[\d.]+)[篇项名]?", m[1])
            return f"{count[1] if count else tr(m[1])}. {tr(m[2])}. View details."
        if m := match(r"论文 (\d+)(?:，(.*))?"):
            label = "Paper " + m[1]
            if not m[2]:
                return label
            status, sep, title = m[2].partition("，")
            return label + " · " + tr(status) + (" · " + tr(title) if sep else "")
        if m := match(r"(\d{2})[\s\u3000]+(.+)"):
            return m[1] + "  " + tr(m[2])
        if m := match(r"专利 (P\d+)"):
            return "Patent " + m[1]
        for prefix, rendered in (("投稿期刊 ", "Submitted to "), ("期刊 IF ", "Journal IF "),
                                 ("项目经费 ", "Project funding · "), ("授权公告号 ", "Grant no. ")):
            if value.startswith(prefix):
                return rendered + tr(value[len(prefix):])
        if " · " in value:
            return " · ".join(tr(part) for part in value.split(" · "))
        self.missing.add(value)
        return value


def add_language_data(html, data, profile):
    reader = PageStrings()
    reader.feed(html)
    translate = English(data, profile)
    entries = {key: translate(key) for key in sorted(reader.strings)}
    if translate.missing:
        print("English translations needed for new content: " + repr(sorted(translate.missing)), file=sys.stderr)
    encoded = json.dumps(entries, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    return html.replace("<!-- bilingual-copy -->", '<script type="application/json" id="bilingual-copy">' + encoded + "</script>")

