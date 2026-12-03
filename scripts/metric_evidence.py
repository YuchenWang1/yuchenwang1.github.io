"""Build the supporting records for the ten home-page metrics."""

from collections import Counter
from decimal import Decimal
from html import escape


PAPER_TOPICS = {
    1: '结合知识图谱与大模型推理桥梁养护措施',
    2: '用自监督图学习辅助桥梁养护决策',
    3: '用少量样本学习桥检报告中的词与句子结构',
    4: '融合多类检测数据评估桥梁状态',
    5: '用本体引导多智能体构建桥梁管养知识图谱',
    6: '结合文本与量测信息推理桥梁养护措施',
    7: '融合视觉与动态应变实现桥梁动态称重',
    8: '山区连续刚构桥的灾后应急监测',
    9: '用分层知识图谱组织板桥检测与养护信息',
    10: '识别桥梁健康监测中的多传感器异常',
    11: '海胆仿生设计与结构渐进折叠',
    12: '量化泡沫填充玻璃纤维复合材料柱轴压响应的不确定性',
    13: '用少量样本提取桥检报告中的关键信息',
    14: '通过领域与任务迁移提取桥检报告信息',
    15: '识别桥梁高空螺栓病害并定位',
}

AUTHOR_ROLES = {'first': '第一作者', 'second': '第二作者', 'collaborator': '合著'}
REVIEW_STAGES = {'second_round': '第二轮审稿'}


def _link(target, label, description=''):
    attributes = ''
    if description:
        description = escape(description, quote=True)
        attributes = f' aria-label="{description}" title="{description}"'
    return f'<a href="#{escape(target, quote=True)}"{attributes}>{escape(label)}</a>'


def _item(heading_html, metadata_html='', original_title=''):
    title = ''
    if original_title:
        language = 'zh-CN' if any('\u4e00' <= c <= '\u9fff' for c in original_title) else 'en'
        title = f'<div class="evidence-original" lang="{language}">{escape(original_title)}</div>'
    metadata = f'<div class="evidence-meta">{metadata_html}</div>' if metadata_html else ''
    return f'<li class="evidence-item"><strong>{heading_html}</strong>{title}{metadata}</li>'


def _content(lead, items, after_html=''):
    return (f'<p class="evidence-lead">{escape(lead)}</p>'
            f'<ul class="evidence-list">{"".join(items)}</ul>{after_html}')


def _paper_link(paper, label=None):
    index = f'{paper["id"]:02d}'
    return _link('paper-' + index, label or index, f'论文 {index}，{paper["title"]}')


def _paper_item(paper, show_details=False):
    topic = PAPER_TOPICS.get(paper['id'], paper['title'])
    venue = paper['venue']
    if venue.startswith('Computing in Civil Engineering 2024:'):
        venue = 'ASCE 会议论文集 · Computing in Civil Engineering 2024'
    fields = []
    if paper['status'] == 'published':
        fields.extend([str(paper['year']), AUTHOR_ROLES.get(paper['role'], '合著'), venue])
    else:
        fields.extend([REVIEW_STAGES.get(paper['status'], '在审'), '投稿期刊 ' + venue])
    metadata=escape(' · '.join(fields))
    if show_details and paper.get('cas')==1:
        english='JCR '+paper['jcr']['quartile'] if paper.get('jcr') else 'CAS Zone 1'
        metadata+=f' · <span data-locale-text="{escape(english)}">中科院一区</span>'
    if show_details and paper.get('impact_factor') not in (None, ''):
        value=escape(str(paper['impact_factor']))
        if paper['status']=='published' and paper['role']=='first':
            value=f'<strong class="evidence-if">{value}</strong>'
        metadata+=f' · 期刊 IF {value}'
    label = f'{paper["id"]:02d}　{topic}'
    formal_title = paper['title'] if show_details and topic != paper['title'] else ''
    return _item(_paper_link(paper, label), metadata, formal_title)


def impact_total(published):
    return sum((Decimal(str(p['impact_factor'])) for p in published if p.get('impact_factor') not in (None,'')), Decimal(0))


def _impact_evidence(published, pending):
    with_if = [p for p in published if p.get('impact_factor') not in (None, '')]
    without_if = [p for p in published if p.get('impact_factor') in (None, '')]
    total = impact_total(with_if)
    groups = {}
    for paper in with_if:
        key = paper['venue'], Decimal(str(paper['impact_factor']))
        groups.setdefault(key, []).append(paper)

    items = []
    for (venue, factor), group in groups.items():
        references = '、'.join(_paper_link(p) for p in group)
        subtotal = factor * len(group)
        items.append(_item(escape(venue), f'{len(group)} 篇 × {factor} = {subtotal}　·　论文 {references}'))

    omitted = []
    if without_if:
        refs = '、'.join(_paper_link(p) for p in without_if)
        omitted.append(f'论文 {refs} 的简历条目未列期刊 IF。')
    if pending:
        refs = '、'.join(_paper_link(p) for p in pending)
        omitted.append(f'稿件 {refs} 在审，另列。')
    note = f'<p class="evidence-note">{"".join(omitted)}</p>' if omitted else ''
    terms=[f'{factor} × {len(group)}' if len(group)>1 else str(factor) for (_,factor),group in groups.items()]
    lead=f'{len(with_if)} 篇已发表论文列有期刊 IF，同一期刊发表多篇时按篇计入。'
    formula=f'<p class="evidence-equation">{" + ".join(terms)} = <strong>{total}</strong></p>'
    return f'<p class="evidence-lead">{escape(lead)}</p>'+formula+'<ul class="evidence-list">'+''.join(items)+'</ul>'+note


def _project_evidence(projects):
    indexed = list(enumerate(projects, 1))
    counted = [(n, p) for scope in ('国家级', '省部级') for n, p in indexed if p['scope'] == scope]
    groups = Counter((p['scope'], p['role']) for _, p in counted)
    breakdown = ' + '.join(f'{count} 项{scope}（{role}）' for (scope, role), count in groups.items())
    items = []
    for n, project in counted:
        metadata = f'{project["role"]} · {project["start"]}–{project["end"]} · {project["source"]}'
        if project.get('amount'):
            metadata += f' · 项目经费 {project["amount"]}'
        items.append(_item(_link(f'project-{n:02d}', project['title']), escape(metadata)))

    notes = []
    for n, project in indexed:
        if project['scope'] == '校级':
            label = _link(f'project-{n:02d}', project['title'])
            metadata = f'{project["start"]}–{project["end"]} · {project["source"]} · {project["role"]}'
            notes.append(f'<p class="evidence-note"><strong>另列校级项目</strong>　{label}<br>{escape(metadata)}</p>')
    return _content(breakdown + '。', items, ''.join(notes))


def metric_evidence(index, papers, patents, projects, profile):
    """Return an HTML fragment for the matching zero-based metric in build.py."""
    published = [p for p in papers if p['status'] == 'published']
    first = [p for p in published if p['role'] == 'first']
    pending = [p for p in papers if p['status'] != 'published']

    if index == 0:
        roles = Counter(p['role'] for p in published)
        lead = (f'{len(published)} 篇已发表，其中第一作者 {roles["first"]} 篇、第二作者 {roles["second"]} 篇、'
                f'其他合著 {len(published) - roles["first"] - roles["second"]} 篇。')
        return _content(lead, [_paper_item(p) for p in published])

    if index == 1:
        subset = [p for p in first if p.get('cas') == 1]
        lead = f'{len(subset)} 篇均以第一作者身份发表在中科院一区期刊，涉及养护决策、桥检报告学习与桥梁状态评估。'
        return _content(lead, [_paper_item(p, show_details=True) for p in subset])

    if index == 2:
        subset = [p for p in first if Decimal(str(p.get('impact_factor') or 0)) > 10]
        journals = len({p['venue'] for p in subset})
        factors = '、'.join(dict.fromkeys(str(p['impact_factor']) for p in subset))
        lead = f'{len(subset)} 篇第一作者论文发表于 {journals} 本期刊，主简历所列的期刊 IF 为 {factors}。'
        return _content(lead, [_paper_item(p, show_details=True) for p in subset])

    if index == 3:
        subset = [p for p in pending if p['role'] == 'first' and p.get('cas') == 1]
        rounds = Counter(REVIEW_STAGES.get(p['status'], '在审') for p in subset)
        stages = '、'.join(f'{n} 篇第一作者稿件处于{stage}' for stage, n in rounds.items())
        lead = f'{stages}。在审稿件单独统计，分区和 IF 对应投稿期刊。'
        return _content(lead, [_paper_item(p, show_details=True) for p in subset])

    if index == 4:
        return _impact_evidence(published, pending)

    if index == 5:
        inventor_roles = {'first': '第一发明人', 'second': '第二发明人'}
        granted = [p for p in patents if p['status'] == '授权']
        second_count = sum(p['role'] == 'second' for p in granted)
        lead = f'{profile["name"]}在 {second_count} 项中国授权发明专利中列第二发明人。'
        items = []
        for patent in granted:
            role = inventor_roles.get(patent['role'], '共同发明人')
            metadata = f'{patent["year"]} 年授权 · {role} · 授权公告号 {patent["number"]}'
            items.append(_item(_link('patent-' + patent['id'], patent['title']), escape(metadata)))
        return _content(lead, items)

    if index == 6:
        return _project_evidence(projects)

    if index == 7:
        application = profile['application']
        lead = application["role"]
        return _content(lead, [_item(_link('award-application', application['title']))])

    if index == 8:
        honor = next(h for h in profile['honors'] if '博士研究生国家奖学金' in h['title'])
        year, month = honor['date'].split('.')
        lead = f'{year} 年 {int(month)} 月获评{honor["title"]}。'
        items = [_item(_link('honors', honor['title']), f'{escape(str(profile["scholarshipYear"]))} 年度')]
        studies = next((r for r in profile['education'] if r['school'] == profile['university'] and '博士' in r['degree']), None)
        if studies:
            description = f'{studies["years"]} · {studies["degree"]}'
            items.append(_item(_link('education', studies['school']), '就读经历 · ' + escape(description)))
        return _content(lead, items)

    if index == 9:
        mentoring = profile['mentoring']
        lead = f'协助指导 {mentoring["count"]} 名硕士研究生，课题涵盖以下方向。'
        return _content(lead, [_item(escape(topic)) for topic in mentoring['topics']])

    raise ValueError(f'Unknown home-page metric {index!r}')
