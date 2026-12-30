"""tools/refcheck.py without the network: python3 tests/test_refcheck.py"""
import os, sys, tempfile; from pathlib import Path
os.environ['REFCHECK_HOME'] = tempfile.mkdtemp(); sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'tools')); import refcheck as C
P = lambda s: C.people(s)[0][0]
# 2 = one person, 1 = only the family name, 0 = nobody
for a, b, v in [('Liu, X.', 'Xiaodong Liu', 2), ('Weizhu Liu', 'Xiaodong Liu', 1), ('Jimmy Ba', 'Jimmy Lei Ba', 2), ('Bill Dolan', 'William B. Dolan', 2), ('Wohlin C', 'Claes Wohlin', 2), ('Frank Kr{\\"u}ger', 'Frank Krueger', 2), ('Yang An', 'An Yang', 2), ('Wei Wang', 'Lei Zhang', 0), ('van der Maaten, Laurens', 'Laurens van der Maaten', 2), ('Marie-Anne Lachaux', 'M.-A. Lachaux', 2), ('Yair Leviathan', 'Yaniv Leviathan', 1)]: assert C.person(P(a), P(b)) == v, (a, b)
for a, b, v in [('Attention is all you need', 'Attention Is All You Need', 'same'), ('Efficient estimation of word representation in vector space', 'Efficient Estimation of Word Representations in Vector Space', 'slip'), ('SoftwareKG---a knowledge graph', 'SoftwareKG', 'sub'), ('Qwen2.5 Technical Report', 'Qwen3 Technical Report', 'near'), ('Large Language Models: A Survey', 'Large Language Models: An Empirical Study', ''), ('Freematch: A simple framework for long-tailed semi-supervised learning', 'FreeMatch: Self-adaptive Thresholding for Semi-supervised Learning', '')]: assert C.title(a, b) == v, (a, b, C.title(a, b))
for a, v in [('Findings of the Association for Computational Linguistics: EMNLP 2023', 'EMNLP'), ('Proceedings of the 58th Annual Meeting of the Association for Computational Linguistics', 'ACL'), ('ICLR 2020 Workshop on X', 'other'), ('Nature', ''), ('arXiv preprint arXiv:1810.04805', 'arXiv')]: assert C.venue(a) == v, (a, C.venue(a))
E = C.read('@string{n = "NeurIPS"}\n@inproceedings{a:1, title = {A {B}etter Way to Count Sheep at Night}, author = "Doe, Ann and Roe, Bob C.", year = 2019, booktitle = n # { 32}}\n@misc(b, title={x})\n@comment{c, title={no}}'); assert set(E) == {'a:1', 'b'} and E['a:1']['booktitle'] == 'NeurIPS 32', E
def ask(who, R, title='A Better Way to Count Sheep at Night', year='2019', **k): f = C.ready(dict(title=title, author=who, year=year, _type='article', **k)); return C.judge(f, R, [])
r = lambda who, title='A Better Way to Count Sheep at Night', years=(2019,), src='DBLP', whole=True: C.rec(title, C.names(who), years, 'https://example.org/1', src, whole=whole)
true = ['Ann Doe', 'Bob C. Roe', 'Cy Poe']
assert ask('Doe, Ann and Roe, B. C. and Poe, Cy', [r(true)])['s'] == 'ok' and ask('Doe, Ann and others', [r(true)])['s'] == 'ok'
assert ask('Kim, Lee and Park, Jo and Choi, Su', [r(true)])['s'] == 'bad'
v = ask('Doe, Ann and Roe, Bob and Poe, Cy and Kim, Lee', [r(true)]); assert v['s'] == 'diff' and 'Lee Kim' in v['d'][0][1], v
assert ask('Doe, Ann and Roe, Bob and Poe, Cy and Kim, Lee', [r(true), r(true + ['Lee Kim'])])['s'] == 'ok'                    # one full record is enough
assert ask('Doe, Ann and Roe, Bob', [r(true)])['d'] == [['author', '3 authors, the entry has 2']]
assert ask('Doe, Ann and Roe, Bob and Poe, Cy', [r(true, years=(2018, 2021))])['s'] == 'ok' and ask('Doe, Ann and Roe, Bob and Poe, Cy', [r(true, years=(2016,))])['d'] == [['year', '2016']]
assert ask('Kim, Lee', [r(true, title='A Better Way to Count Goats at Noon')]) is None and ask('Kim, Lee', [r(['Lee Kim']), r(true)])['s'] == 'ok'                                  # two works of one title
assert ask('', [r(true, title='Jibo')], title='Jibo', year='2018', url='https://example.org') is None
assert C.arxiv_id(dict(journal='arXiv preprint arXiv:1810.04805')) == '1810.04805' and C.arxiv_id(dict(eprint='2010.11929v2')) == '2010.11929' and C.arxiv_id(dict(note='none')) is None
print('ok')
