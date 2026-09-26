import ast
import re

with open('/home/xploitghost/Desktop/MaterialHarmonizer/backend/python/part_0to4.py', 'r', encoding='utf-8') as f:
    lines = f.readlines()

# Remove magic commands and colab imports
cleaned_lines = []
for line in lines:
    if line.strip().startswith('!'):
        continue
    cleaned_lines.append(line)

source = "".join(cleaned_lines)
tree = ast.parse(source)

new_body = []
for node in tree.body:
    if isinstance(node, ast.FunctionDef):
        new_body.append(node)
    elif isinstance(node, ast.ClassDef):
        new_body.append(node)
    elif isinstance(node, ast.Import) or isinstance(node, ast.ImportFrom):
        is_colab = False
        for name in node.names:
            if 'google.colab' in name.name:
                is_colab = True
        if hasattr(node, 'module') and node.module and 'google.colab' in node.module:
            is_colab = True
        if not is_colab:
            new_body.append(node)
    elif isinstance(node, ast.Assign):
        targets = node.targets
        if len(targets) == 1 and isinstance(targets[0], ast.Name) and targets[0].id.isupper():
            new_body.append(node)

tree.body = new_body
with open('/home/xploitghost/Desktop/MaterialHarmonizer/backend/python/matching_utils.py', 'w', encoding='utf-8') as f:
    f.write(ast.unparse(tree))

