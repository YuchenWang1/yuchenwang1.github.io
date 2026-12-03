"""Build the static website with the Python standard library."""
from pathlib import Path
from string import Template
from html import escape
from tempfile import TemporaryDirectory
import json
import re
from metric_evidence import impact_total, metric_evidence
from bilingual import English, add_language_data

ROOT = Path(__file__).resolve().parents[1]
SRC, DATA, DIST = ROOT/'src', ROOT/'data', ROOT
ASSETS = DIST / 'assets'
PDF_NAME = '王瑜晨_东南大学_桥梁智能评估与决策.pdf'

def read(name):
    return json.loads((DATA/(name+'.json')).read_text(encoding='utf-8'))

def e(value):
    return escape(str(value), quote=True)

def keep_terms(text, terms):
    return re.sub('|'.join(map(re.escape,terms)),lambda m:'<span class="keep-words">'+m[0]+'</span>',e(text))

profile = read('profile')
papers, patents, projects = map(read, ('publications','patents','projects'))
jcr=read('journal-quartiles')
for paper in papers:
    paper['jcr']=jcr['journals'].get(paper['venue'])
directions, talks = map(read, ('research','conferences'))
school_marks, models = map(read, ('schools','models'))
by_id = {p['id']:p for p in papers}
paper_id = lambda i: f'paper-{i:02}'
chapters = [
    ('home','首页','',''), ('education','教育背景','Education','path'),
    ('research','研究方向','Research','focus'), ('publications','论文成果','Publications',''),
    ('projects','科研项目','Research','projects'), ('evaluation','科技评价','Research','evaluation'),
    ('honors','荣誉奖项','Honors','& awards'), ('conferences','会议报告','Conference','presentations'),
    ('service','学术服务','Academic','service')
]

landmarks = {
    '香港': ('hong-kong', 'Hong Kong', '维多利亚港 · 中银大厦'),
    '匹兹堡': ('pittsburgh', 'Pittsburgh', '三姐妹桥 · PPG 广场'),
    '杭州': ('hangzhou', 'Hangzhou', '西湖 · 雷峰塔'),
    '重庆': ('chongqing', 'Chongqing', '洪崖洞 · 千厮门大桥')
}

def author(text):
    return re.sub(r'Wang, Y\. C\.|王瑜晨',r'<strong>\g<0></strong>',e(text))

def ico(kind):
    paths = {'mail':'<rect x="2" y="4" width="16" height="12" rx="1.6"/><path d="m3 5 7 6 7-6"/>',
             'phone':'<path d="m6 2 2.5 4-2.1 2a13 13 0 0 0 5.6 5.6l2-2.1 4 2.5c-.1 2.5-1.6 4.1-3.8 3.9A16.5 16.5 0 0 1 2.1 5.8C1.9 3.6 3.5 2.1 6 2z"/>',
             'calendar':'<rect x="2.5" y="4" width="15" height="13" rx="1.5"/><path d="M6 2v4m8-4v4M3 8h14"/>',
             'copy':'<rect x="7" y="7" width="10" height="11" rx="1.4"/><path d="M12.5 4V2.6H3V14h1.6"/>',
             'download':'<path d="M10 2.5v9.8M6 8.6l4 4 4-4m-11 4v4h14v-4"/>'}
    return '<svg class="icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[kind]+'</svg>'

def download(label):
    return f'<a class="download" href="assets/WangYuchen_CV.pdf" download="{PDF_NAME}" aria-label="下载中文 PDF 简历" title="下载中文 PDF 简历"><span class="roll" data-label="{label}">{label}</span>{ico("download")}</a>'

def preferences():
    return ('<div class="view-controls" role="group" aria-label="页面设置">'
        '<button type="button" class="view-button language-button" data-switch-language aria-label="切换到英文" title="Switch to English"><span lang="en">EN</span></button>'
        '<button type="button" class="view-button theme-button" data-switch-theme role="switch" aria-checked="false" aria-label="浅色主题" title="切换为浅色主题">'
        '<svg class="theme-sun" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round"><circle cx="12" cy="12" r="3.65"/><path d="M12 2.2v2M12 19.8v2M2.2 12h2m15.6 0h2M5.1 5.1l1.4 1.4m11 11 1.4 1.4M5.1 18.9l1.4-1.4m11-11 1.4-1.4"/></svg>'
        '<svg class="theme-moon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.1A8.3 8.3 0 0 1 10 3.5a8.6 8.6 0 1 0 10 10.6Z"/></svg>'
        '<span class="theme-caption">浅色</span></button></div>')

def localized_art(path):
    relative=Path(path).relative_to('assets')
    alternative=relative.with_name(relative.stem+'-en'+relative.suffix)
    english=f' data-en-src="assets/{alternative.as_posix()}"' if (ASSETS/alternative).is_file() else ''
    return f'src="{path}"{english}'

def contact_line():
    p=profile
    return (f'<a href="tel:{e(p["phone"])}">{ico("phone")}{e(p["phoneDisplay"])}</a>'
        f'<span class="email-pair"><a href="mailto:{e(p["email"])}">{ico("mail")}{e(p["email"])}</a>'
        f'<button class="copy-mail" type="button" data-copy="{e(p["email"])}" aria-label="复制邮箱" title="复制邮箱">{ico("copy")}<span>复制</span></button></span>'
        f'<span class="graduation">{ico("calendar")}预计 {e(p["graduation"])} 毕业</span>')

def heading(i):
    key,cn,en,end=chapters[i]
    ending=f' <span class="heading-end">{e(end)}</span>' if end else ''
    return (f'<header class="chapter-heading" data-story="heading"><p class="section-line"><span class="chapter-number" aria-hidden="true">{i:02}</span><span>{cn}</span></p>'
        f'<h2 id="{key}-title" lang="en" class="english">{e(en)}{ending}</h2></header>')

def section(i, body, layout=''):
    key,cn,_,_=chapters[i]
    return (f'<section class="chapter {layout}" id="{key}" data-chapter="{cn}" aria-labelledby="{key}-title">'
            f'<div class="wrap"><div class="chapter-flow">{heading(i)}<div class="chapter-content">{body}</div></div></div></section>')

def navigation():
    def letters(name):
        return ''.join(f'<i style="--on:{n*45}ms;--off:{(len(name)-1-n)*45}ms">{e(c)}</i>' for n,c in enumerate(name))
    return ''.join(f'<li data-rail="{key}"><a class="rail-stop" href="#{key}" aria-label="{i:02} {cn}">'
        f'<i class="nav-dot" aria-hidden="true"></i><i class="rail-bar" aria-hidden="true"></i><span class="rail-label" aria-hidden="true"><b class="stop-number">{i:02}</b><span class="rail-characters">{letters(cn)}</span></span></a></li>'
        for i,(key,cn,_,_) in enumerate(chapters))

def paper_navigation():
    links=[]
    english=English(DATA,profile)
    for p in papers:
        role={'first':'第一作者','second':'导师一作 · 本人二作','collaborator':'合作作者'}[p['role']]
        review=p['status']!='published'
        summary=' · '.join(v for v in ['二轮在审' if review else '已发表',role,ranktext(p),
                              ('IF '+str(p['impact_factor'])) if p['impact_factor'] else ''] if v)
        en_summary=' · '.join(v for v in [english('二轮在审' if review else '已发表'),english(role),english_rank(p),('IF '+str(p['impact_factor'])) if p['impact_factor'] else '',english(p['title'])] if v)
        links.append(f'<a class="paper-stop" href="#{paper_id(p["id"])}" aria-label="论文 {p["id"]}，{e(summary)}，{e(p["title"])}" data-aria-en="Paper {p["id"]} · {e(en_summary)}">'
            f'<i class="nav-dot" aria-hidden="true"></i><i class="rail-bar" aria-hidden="true"></i><b class="stop-number" aria-hidden="true">{p["id"]:02}</b></a>')
    links.append('<a class="paper-stop patent-stop" href="#patents" aria-label="跳至两项授权发明专利"><i class="nav-dot" aria-hidden="true"></i><i class="rail-bar" aria-hidden="true"></i><b class="stop-number" aria-hidden="true">专利</b></a>')
    return '<nav class="paper-axis" aria-label="论文与专利索引" hidden><div class="paper-stops">'+''.join(links)+'</div></nav>'

published=[p for p in papers if p['status']=='published']
firsts=[p for p in papers if p['role']=='first']
first_pub=[p for p in published if p['role']=='first']
total_if=impact_total(published)
impact_summary=(f'>{int(total_if)}' if total_if!=int(total_if) else str(int(total_if)))
metrics=[
    (len(published),'篇','已发表 SCI / EI 论文','publications',''),
    (sum(p['cas']==1 for p in first_pub),'篇','已发表一作 · 中科院一区','paper-01','accent'),
    (sum(float(p['impact_factor'] or 0)>10 for p in first_pub),'篇','已发表一作 · IF > 10','paper-01','accent'),
    (sum(p['status']!='published' and p['cas']==1 for p in firsts),'篇','在审一作 · 中科院一区','paper-05',''),
    (impact_summary,'','已发表论文 · 期刊 IF 按篇累计','publications','accent'),
    (len(patents),'项','授权发明专利','patents',''),
    (sum(p['scope'] in ('国家级','省部级') for p in projects),'项','参与国家、省部级项目','projects',''),
    ('协会科技奖','','申报 · 唯一学生完成人','award-application',''),
    ('国家奖学金','',str(profile['scholarshipYear'])+' 年度博士研究生','honors','gold'),
    (profile['mentoring']['count'],'名','协助指导硕士研究生','mentoring','')
]

def counter_face(value):
    """The real digits remain in normal flow while a reel passes over each one."""
    return ''.join(f'<span class="od-slot"><span class="od-face">{c}</span></span>'
                   if c in '0123456789' else e(c) for c in str(value))

def metric(value,unit,label,target,color,index):
    numeric=bool(re.fullmatch(r'[>0-9]+',str(value)))
    value_class='number' if numeric else 'word'
    motion=' data-roll' if numeric else ''
    face=counter_face(value) if numeric else e(value)
    return (f'<a class="metric {color}" href="#{target}" data-metric="{index}" style="--tile-order:{index}" aria-expanded="false" aria-controls="metric-detail" aria-label="{e(value)}{e(unit)}，{e(label)}，查看详情">'
        f'<span class="tile-open" aria-hidden="true">↗</span><span class="metric-top"><span class="metric-value {value_class}"{motion}>{face}</span><small>{e(unit)}</small></span>'
        f'<span class="metric-label">{e(label)}</span></a>')

def metric_details():
    cards=[]
    actions=('查看全部论文','查看代表论文','查看代表论文','查看在审条目','查看论文列表','查看授权专利','查看项目清单','查看申报记录','查看荣誉记录','查看指导方向')
    for i,(value,unit,label,target,_) in enumerate(metrics):
        records=metric_evidence(i,papers,patents,projects,profile)
        cards.append(f'<article data-metric-detail="{i}" hidden><div class="metric-summary">'
            f'<h2 class="sheet-kicker" id="metric-title-{i}">{e(label)}</h2><p class="sheet-value">{e(value)}<small>{e(unit)}</small></p>'
            f'<a class="sheet-link" href="#{target}">{actions[i]}</a></div>'
            f'<div class="sheet-evidence" role="region" tabindex="0" aria-label="{e(label)}的明细" data-lenis-prevent>{records}</div></article>')
    return ''.join(cards)

def edu_row(row):
    school=school_marks[row['school']]
    english=f'<i lang="de">{e(row["en"])}</i>' if 'en' in row else ''
    mentors=''.join(f'<span>{e(t)}</span>' for t in row['mentors'].split('｜') if t)
    return (f'<article class="edu-row row" data-story="school"><img class="school-mark" src="{e(school["src"])}" alt="{e(school["title"])}" width="240" height="180" loading="lazy">'
        f'<span class="edu-track" aria-hidden="true"><i class="edu-fill"></i><i class="edu-station"></i></span><div class="edu-years">{e(row["years"])}</div><div class="edu-body"><h3>{e(row["school"])}</h3>{english}<p>{e(row["degree"])}</p><div class="mentors">{mentors}</div></div></article>')

def authorship(role):
    labels={'first':'第一作者','second':'导师一作 · 本人二作'}
    return f'<span class="tag role-{role}">{labels[role]}</span>' if role in labels else ''

def ranktext(p):
    return {1:'中科院一区',2:'中科院二区',3:'中科院三区',4:'中科院四区'}.get(p['cas'],p['index'] or '')

def english_rank(p):
    if p['jcr']:
        prefix='Target journal · ' if p['status']!='published' else ''
        return prefix+'JCR '+p['jcr']['quartile']
    return p['index'] or ''

def paper_row(p, unique=False):
    idattr=f' id="{paper_id(p["id"])}" tabindex="-1"' if unique else ''
    model_id=f'{p["id"]:02}'
    source_image=localized_art(f'assets/art/models/paper-{model_id}.svg')
    model=(f'<img class="paper-mark" {source_image} '
           f'width="320" height="156" loading="lazy" alt="{e(models[model_id])}">')
    rank=ranktext(p)
    factor=p['impact_factor']
    tier='highest' if p['cas']==1 and float(factor or 0)>=10 else 'upper' if p['cas']==1 else 'basic'
    title=e(p['title'])
    titlelang='zh-CN' if re.search('[\u3400-\u9fff]',p['title']) else 'en'
    source=f'<cite>{e(p["venue"])}</cite>'+(' <span class="volume">· '+e(p['detail'])+'</span>' if p['detail'] else '')
    status='<span class="tag review">二轮在审</span>' if p['status']=='second_round' else ''
    note=f'<span class="tag note">{e(p["note"])}</span>' if p['note'] else ''
    rankhtml=''
    if rank or english_rank(p):
        tip=''
        if p['jcr']:
            categories=' / '.join(c['name'].title() for c in p['jcr']['categories'])
            tip=f' data-title-en="{e(str(jcr["jif_year"])+" JIF quartile · "+categories)}"'
        only=' data-en-only' if not rank else ''
        sheen=' data-cas-one' if p['cas']==1 else ''
        rankhtml=f'<span class="rank"{only}{tip}{sheen}><span data-locale-text="{e(english_rank(p))}">{e(rank)}</span></span>'
    published_first=p['role']=='first' and p['status']=='published'
    factor_class='factor factor-featured' if published_first else 'factor'
    impact=f'<span class="{factor_class}" title="简历所列期刊影响因子"><small>IF</small> <span class="factor-value">{e(factor)}</span></span>' if factor else ''
    link_url=p.get('doi') or p.get('official_url')
    link_text='DOI' if p.get('doi') else '期刊官网' if p.get('link_kind')=='journal' else '官方文章页'
    article_link=(f'<a class="paper-link" href="{e(link_url)}" target="_blank" rel="noopener noreferrer" aria-label="{link_text} · {title}（新窗口）">{link_text}</a>' if link_url else '')
    highlight='primary-result' if published_first else ''
    return (f'<article data-story="paper" class="paper row tier-{tier} {highlight}"{idattr}>'
        f'<div class="entry-index" aria-label="论文 {p["id"]}"><b>{p["id"]:02}</b></div>'
        f'<div class="paper-main"><h3 lang="{titlelang}"><span class="paper-title">{title}</span> <time class="paper-year" datetime="{p["year"]}">({p["year"]})</time></h3><p class="authors">{author(p["authors"])}</p>'
        f'<p class="publication-source">{source} {article_link}</p></div>'
        f'<div class="paper-rank">{model}<div class="rank-line">{rankhtml}{impact}</div><div class="tags">{authorship(p["role"])}{status}{note}</div></div></article>')

def patent_row(p):
    order={'first':'第一发明人','second':'第二发明人'}.get(p['role'],'共同发明人')
    return (f'<article data-story="entry" class="patent row" id="patent-{e(p["id"])}" tabindex="-1"><div class="entry-index"><b>{e(p["id"])}</b><span>{p["year"]}</span></div>'
        f'<div><h3>{e(p["title"])}</h3><p class="authors">{author(p["authors"])}</p><div class="tags"><span class="tag">{order}</span></div></div>'
        f'<div class="patent-code"><span class="tag">已授权</span><b>{e(p["number"])}</b></div></article>')

def card(d):
    i=d['id']
    image=localized_art(f'assets/art/concept-{int(i)}.svg')
    return (f'<a class="research-card" data-story="research" href="#research-{i}" aria-haspopup="dialog" aria-label="探索{e(d["title"])}">'
        f'<div class="card-heading"><span class="card-id">{i}</span><h3>{e(d["title"])}</h3></div>'
        f'<div class="research-plate"><img {image} alt="" loading="lazy"></div>'
        f'<div class="card-copy"><p>{e(d["short"])}</p></div><span class="explore"><span>研究详情</span><span aria-hidden="true">↗</span></span></a>')

def diagram(d):
    lane=''.join(f'<div class="lane"><span>{e(a)}</span><i aria-hidden="true"></i><b>{e(b)}</b></div>' for a,b in d['diagram'])
    image=localized_art(f'assets/art/concept-{int(d["id"])}.svg')
    return (f'<figure class="method"><div class="diagram-sides"><img {image} width="325" height="147" alt=""><div class="lanes">{lane}</div></div>'
        '<figcaption>研究方法示意</figcaption></figure>')

def detail(d):
    i=d['id']
    points=''.join('<li>'+e(p)+'</li>' for p in d['points'])
    extra=''.join(f'<a href="#patent-{p}">专利 {p}</a>' for p in d['patents'])+''.join(f'<a href="#talk-{n:02}">{e(conference_art(next(t for t in talks if t["id"]==n))[3])}</a>' for n in d['talks'])
    ext=f'<div class="related-links">{extra}</div>' if extra else ''
    return (f'<article class="detail-article" data-detail="{i}" hidden><p class="section-line"><span>{i}</span><i></i><span>研究方向</span></p>'
        f'<h2 id="detail-title-{i}">{e(d["title"])}</h2><p class="detail-question">{e(d["question"])}</p>{diagram(d)}'
        f'<h3 class="minor-title">主要研究内容</h3><ul class="contributions">{points}</ul><div class="related-head"><h3 class="minor-title">代表性论文</h3><span>{len(d["papers"])} 篇</span></div>'
        +''.join(paper_row(by_id[n]) for n in d['papers'])+ext+'</article>')

def project_table():
    result=[]
    for n,p in enumerate(projects,1):
        role=p['role']
        fee=f'<span class="funding">{e(p["amount"])}</span>' if p['amount'] else ''
        result.append(f'<article data-story="entry" class="project row" id="project-{n:02}" tabindex="-1"><div class="project-period">{p["start"]} – {p["end"]}</div>'
            f'<div><h3>{e(p["title"])}</h3><p>{e(p["source"])} {fee}</p></div><span class="tag {("role-first" if role=="主持" else "")}">{role}</span></article>')
    return ''.join(result)

def timeline():
    lo=min(p['start'] for p in projects); hi=max(p['end'] for p in projects)
    ticks=''.join(f'<span>{year}</span>' for year in range(lo,hi+1))
    rows=[]
    for n,p in enumerate(projects,1):
        start=(p['start']-lo)/(hi-lo+1)*100
        width=(p['end']-p['start']+1)/(hi-lo+1)*100
        state={'主持':'lead','主研':'core','参与':'participant'}[p['role']]
        rows.append(f'<a href="#project-{n:02}" aria-label="{e(p["title"])}，{p["start"]} 至 {p["end"]}，{p["role"]}" title="{e(p["title"])}"><i class="{state}" style="left:{start:g}%;width:{width:g}%;--bar-index:{n-1}"></i></a>')
    return f'<div class="timeline" data-story="timeline" style="--years:{hi-lo+1}"><div class="timeline-years">'+ticks+'</div><div class="bars">'+''.join(rows)+'</div><div class="legend"><span>主持</span><span>主研</span><span>参与</span></div></div>'

def evaluation():
    v=profile['evaluation'];a=profile['application']
    # Keep the award category together when the full name wraps on narrow screens.
    award=re.fullmatch(r'(\d{4})年度(.+?)(（[^（）]+）)?',a['title'])
    award_label=f'奖励申报 · {award[1]} 年度' if award else '奖励申报'
    award_name=keep_terms(award[2] if award else a['title'],('科学技术奖',))
    if award and award[3]:
        award_name+=f' <span class="award-category">{e(award[3])}</span>'
    return (f'<div class="evaluation-text" data-story="entry"><p class="small-label">{e(v["organizer"])} · 成果评价</p><h3>{e(v["project"])}</h3>'
        f'<p class="conclusion">{e(v["result"])}</p>'
        f'<p class="support">支撑创新点 {v["innovation"]}，<strong>{e(v["contribution"])}</strong>。</p></div>'
        f'<article data-story="entry" class="application" id="award-application" tabindex="-1"><p class="small-label">{award_label}</p>'
        f'<h3 aria-label="{e(a["title"])}">{award_name}</h3><p class="application-role"><strong>{e(a["role"])}</strong></p></article>')

def honors():
    out=[]
    for a in profile['honors']:
        year,month=a['date'].split('.')
        out.append(f'<article data-story="entry" class="honor row"><time datetime="{year}-{month}"><b>{year}</b><small>.{month}</small></time>'
            f'<div><h3>{e(a["title"])}</h3>'+('<p>'+e(a['detail'])+'</p>' if a['detail'] else '')+'</div></article>')
    return ''.join(out)

def talk_row(t):
    slug,en,label,short=conference_art(t)
    return (f'<article class="talk row" data-story="talk" id="talk-{t["id"]:02}" tabindex="-1">'
        f'<div class="talk-art" aria-hidden="true"><span lang="en">{e(en)}</span><img src="assets/art/landmark-{slug}.svg" alt="" loading="lazy" width="760" height="460"></div>'
        f'<div class="talk-copy"><p class="talk-dateline"><time>{t["year"]}</time><i></i>{e(t["city"])} · {e(t["country"])}</p>'
        f'<h3>{e(t["title"])}</h3><p class="authors">{author(t["authors"])}</p><p class="publication-source"><cite>{e(t["meeting"])}</cite></p>'
        f'<span class="tag">{e(t["type"])}</span></div></article>')

def conference_art(t):
    slug,en,label=landmarks[t['city']]
    if t['id']==2:slug,label='hong-kong-ferry','尖沙咀钟楼 · 天星小轮'
    if t['id']==4:slug,label='hong-kong-tsingma','青马大桥'
    short={1:'科学机器学习与大模型会议',2:'土木工程贝叶斯方法研讨会',3:'Computing in Civil Engineering',
           4:'IABSE 东亚青年论坛',5:'智能基础设施结构健康监测会议',6:'桥梁智能检测与安全评价论坛'}
    return slug,en,label,short[t['id']]

def gallery():
    def figure(t,clone):
        slug,_,label,short=conference_art(t)
        focus=' tabindex="-1"' if clone else ''
        return (f'<a class="city" href="#talk-{t["id"]:02}"{focus}><img loading="lazy" width="760" height="460" src="assets/art/landmark-{slug}.svg" alt="{e(t["city"])}，{e(label)}的原创示意">'
            f'<span class="city-caption"><b>{e(t["city"])}</b><span>{t["year"]} · {e(short)}</span></span></a>')
    def track(items,cls):
        cards=''.join(figure(t,False) for t in items)
        repeat=''.join(figure(t,True) for t in items)
        return f'<div class="strip {cls}"><div class="strip-inner"><div class="strip-group">{cards}</div><div class="strip-group" aria-hidden="true">{repeat}</div></div></div>'
    return ('<div class="gallery"><div class="gallery-head" data-story="entry"><div><h3>会议城市图带</h3><p>原创地标示意</p></div>'
        '<button type="button" class="motion-toggle" aria-pressed="false">暂停图带</button></div>'
        +track(talks[::2],'desktop-strip')+track(talks[1::2],'desktop-strip reverse')+track(talks,'mobile-strip')+'</div>')

def conference_body():
    return '<div class="talk-list">'+''.join(talk_row(t) for t in talks)+'</div>'+gallery()

def service():
    ment=profile['mentoring']
    topics=''.join(f'<li>{e(topic)}</li>' for topic in ment['topics'])
    gallery=[]
    for j in read('journals'):
        cover=f'<img src="{e(j["cover"])}" alt="" loading="lazy" width="150" height="200">' if j.get('cover') else ''
        gallery.append(f'<a class="journal" data-story="journal" href="{e(j["url"])}" target="_blank" rel="noopener noreferrer"><span class="book-cover">{cover}</span>'
            f'<cite lang="en">{e(j["name"])}</cite></a>')
    return (f'<div class="mentoring" data-story="entry" id="mentoring" tabindex="-1"><div class="mentor-count"><p>协助指导</p><strong class="number" data-roll>{counter_face(ment["count"])}</strong><span>名硕士研究生</span></div>'
        f'<ol class="mentor-topics">{topics}</ol></div><div class="reviewers" id="reviewed-journals" tabindex="-1"><h3 data-story="caption">SCI 期刊审稿人</h3><div class="cover-shelf">'+''.join(gallery)+'</div></div>')

def publication_stats():
    items=[(len(published),'已发表 SCI / EI'),(len(firsts),'第一作者（含在审）'),
           (impact_summary,'按篇累计期刊 IF'),(len(patents),'授权发明专利')]
    return ''.join(f'<div><strong class="number" data-roll>{counter_face(value)}</strong><span>{e(label)}</span></div>'
                   for value,label in items)

def website():
    p=profile
    edu=''.join(edu_row(v) for v in p['education'])
    pubbody=('<div class="pub-stats" data-story="entry">'+publication_stats()+'</div><div class="publication-list">'
        +''.join(paper_row(v,True) for v in papers)+'</div><div id="patents" class="patents-heading" data-story="entry" tabindex="-1"><h3>授权发明专利</h3></div>'+''.join(patent_row(v) for v in patents))
    values={k:e(v) for k,v in p.items() if isinstance(v,(int,str))}
    links=''.join(f'<a href="{e(v["url"])}" target="_blank" rel="noopener noreferrer">{e(v["label"])}</a>' for v in p.get('academicLinks',[]) if v['url'].startswith('https://'))
    values.update(bridge_motion=(SRC/'bridge-motion.html').read_text(encoding='utf8'),
        opening_wordmark=(ASSETS/'art/opening-wordmark.svg').read_text(encoding='utf8'),
        page_title=f'{p["name"]} {p["enFirst"]} {p["enLast"]} · {p["university"]} · {p["field"]}',
        hero_directions=''.join(f'<a href="#research-{e(d["id"])}" aria-haspopup="dialog" data-en-text="{e(d["en"])}">{e(d["homeLabel"])}</a>' for d in directions),
        description=e(p['overview']),download=download('下载 PDF'),navigation=navigation(),preferences=preferences(),
        mobile_navigation=''.join(f'<a href="#{key}"><small>{i:02}</small>{cn}</a>' for i,(key,cn,_,_) in enumerate(chapters)),
        metrics=''.join(metric(*m,index=i) for i,m in enumerate(metrics)),metric_details=metric_details(),paper_navigation=paper_navigation(),
        hero_contact=contact_line(),education_section=section(1,'<div class="education-list">'+edu+'</div>','education'),
        research_section=section(2,f'<p class="intro scrub" data-story="intro">{e(p["overview"])}</p><div class="research-grid">'+''.join(card(d) for d in directions)+'</div>'),
        publication_section=section(3,pubbody),project_section=section(4,timeline()+project_table()),
        evaluation_section=section(5,evaluation()),honors_section=section(6,honors()),
        conference_section=section(7,conference_body()),service_section=section(8,service()),
        footer_contact=f'<a href="mailto:{e(p["email"])}">{e(p["email"])}</a><a href="tel:{e(p["phone"])}">{e(p["phoneDisplay"])}</a>',
        profiles_class='with-profiles' if links else '',academic_profiles=f'<div class="foot-links"><h2>学术主页</h2>{links}</div>' if links else '',
        footer_download=download('下载 PDF 简历'),dialog_content=''.join(detail(d) for d in directions))
    html=Template((SRC/'index.tpl.html').read_text(encoding='utf8')).substitute(values)
    return add_language_data(html, DATA, p)

def build():
    with TemporaryDirectory(dir=DIST) as folder:
        page=Path(folder)/'index.html'
        page.write_text(website(),encoding='utf-8')
        page.replace(DIST/'index.html')

if __name__=='__main__':
    build()
