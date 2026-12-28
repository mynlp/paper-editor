"""tools/refs.py without the network: python3 tests/test_refs.py"""
import sys; from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'tools')); import refs as R
F = R.entries('@string{x = "y"}\n@article{a:1, title = {{BERT}: Pre-training of {\\"U}ber}, author = "Devlin, Jacob and Chang, M", year = 2019, journal={arXiv preprint arXiv:1810.04805}}\n@misc(b, title={no})\n@inproceedings{c2, title = "A " # "B", url = {https://aclanthology.org/P13-1133/} }')
assert set(F) == {'a:1', 'c2'} and R.tex(F['a:1']['title']) == 'BERT: Pre-training of Uber' and F['c2']['title'] == 'A B' and R.first(F['a:1']['author']) == 'devlin', F
assert R.arxiv_id(F['a:1']) == '1810.04805' and R.arxiv_id(dict(eprint='2010.11929v2')) == '2010.11929' and R.arxiv_id(dict(archivePrefix='x', note='none')) is None
near = [("2 OLMo 2 Furious (COLM's Version)", '2 OLMo 2 Furious', 1), ('Qwen3.5: Towards Native Multimodal Agents', 'Qwen3.8-Omni: Towards Native Omni-Modal Agents', 0), ('Uncovering the Computational Ingredients that Support Human-Like Conceptual Representations in Large Language Models', 'Uncovering the Computational Ingredients of Human-Like Representations in LLMs', 1), ('Language Models are Few-Shot Learners', 'Language Models are Unsupervised Multitask Learners', 0)]
for a, b, v in near: assert R.near(a, b) == bool(v), (a, b)
assert R.titled(['Attention Is All\nYou Need Ashish Vaswani'], dict(title='Attention is All you Need', author='Vaswani, A')) and not R.titled(['Something else entirely by Vaswani'], dict(title='Attention is All you Need', author='Vaswani, A'))
assert R.fname('DBLP:conf/x/1').endswith('.json') and '/' not in R.fname('DBLP:conf/x/1') and R.fname('a:b') != R.fname('a-b')
print('ok')
