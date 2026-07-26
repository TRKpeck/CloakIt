import json, re
m = json.load(open("static/models/tfjs/extractor_0/model.json"))
text = json.dumps(m["modelTopology"])
for match in re.finditer(r'"L2"[^}]*\}', text):
    start = text.rfind("{", 0, match.start())
    print(text[start:match.end()])
    print("---")
