import json

m = json.load(open("static/models/tfjs/extractor_0/model.json"))
text = json.dumps(m["modelTopology"])
idx = text.find('"Normalization"')
if idx >= 0:
    # find the enclosing object
    start = text.rfind("{", 0, idx)
    # find matching end - count braces
    depth = 0
    for i in range(start, len(text)):
        if text[i] == "{":
            depth += 1
        elif text[i] == "}":
            depth -= 1
            if depth == 0:
                print(text[start:i+1])
                break
else:
    print("Not found")
