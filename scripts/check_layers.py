import json, re

for name in ["extractor_0", "extractor_2"]:
    m = json.load(open(f"static/models/tfjs/{name}/model.json"))
    text = json.dumps(m["modelTopology"])
    classes = set(re.findall(r'"class_name":\s*"([^"]+)"', text))
    print(f"{name}: {sorted(classes)}")
