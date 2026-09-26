import re

with open('/home/xploitghost/Desktop/MaterialHarmonizer/backend/python/part_0to4.py', 'r', encoding='utf-8') as f:
    lines = f.readlines()

out_lines = []
skip = False
for line in lines:
    # Skip colab imports
    if 'google.colab' in line:
        continue
    # Skip any top level prints or dataframe operations
    if re.match(r'^(print|df|uploaded|filename|before|missing_|required_|original_|remaining_|true_duplicate|extra_duplicate|part4|layer1_|display|missing_report)\b', line):
        if line.strip().endswith('('):
            skip = True
        continue
    if skip:
        if line.strip().endswith(')') or ')' in line:
            skip = False
        continue
        
    out_lines.append(line)

with open('/home/xploitghost/Desktop/MaterialHarmonizer/backend/python/matching_utils.py', 'w', encoding='utf-8') as f:
    f.writelines(out_lines)
