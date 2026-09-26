import pandas as pd
import pandas as pd
import numpy as np
import re
MISSING_TOKENS = {'', 'na', 'n/a', 'n.a', 'n.a.', 'nan', 'null', 'none', 'nil', 'not available', 'not applicable', 'not specified', 'not provided', 'not mentioned', 'unknown', 'undefined', '-', '--', '---', '.', '..', '...', '?', '??', '???'}

def clean_missing_value(value):
    if pd.isna(value):
        return pd.NA
    if isinstance(value, str):
        value = value.strip()
        value = re.sub('\\s+', ' ', value)
        lower_value = value.lower()
        if lower_value in MISSING_TOKENS:
            return pd.NA
        if re.fullmatch('[-_.?/]+', value):
            return pd.NA
        return value
    return value

def is_valid_material_text(value):
    if pd.isna(value):
        return False
    value = str(value).strip()
    if value == '':
        return False
    if value.lower() in MISSING_TOKENS:
        return False
    if re.fullmatch('[-_.?/]+', value):
        return False
    return True
import re
WORD_MAP = {'alternating current': 'ac', 'direct current': 'dc', 'ampere': 'a', 'amperes': 'a', 'amp': 'a', 'amps': 'a', 'volt': 'v', 'volts': 'v', 'kilovolt': 'kv', 'kilovolts': 'kv', 'millimeter': 'mm', 'millimeters': 'mm', 'millimetre': 'mm', 'millimetres': 'mm', 'centimeter': 'cm', 'centimeters': 'cm', 'centimetre': 'cm', 'centimetres': 'cm', 'meter': 'm', 'meters': 'm', 'metre': 'm', 'metres': 'm', 'pascal': 'pa', 'pascals': 'pa', 'bar': 'bar', 'bars': 'bar', 'kilogram': 'kg', 'kilograms': 'kg', 'gram': 'g', 'grams': 'g', 'diameter': 'dia', 'diam': 'dia', 'number': 'no', 'nos': 'no'}

def basic_clean(text):
    text = str(text).lower()
    text = text.replace('×', 'x')
    text = text.replace('–', '-')
    text = text.replace('—', '-')
    text = text.replace('°', ' deg ')
    text = re.sub('\\s+', ' ', text)
    return text.strip()

def standardize_words(text):
    text = basic_clean(text)
    for old, new in sorted(WORD_MAP.items(), key=lambda x: len(x[0]), reverse=True):
        text = re.sub(f'\\b{re.escape(old)}\\b', new, text)
    return text
UNIT_PATTERN = re.compile('(?P<number>\\d+(?:\\.\\d+)?)\\s*(?P<unit>mm|cm|m|kv|v|a|bar|pa|kg|g)\\b', flags=re.IGNORECASE)

def normalize_number_units(text):
    text = standardize_words(text)

    def replace_unit(match):
        number = match.group('number')
        unit = match.group('unit').lower()
        return f'{number}{unit}'
    return UNIT_PATTERN.sub(replace_unit, text)

def clean_text(text):
    text = normalize_number_units(text)
    text = re.sub('[,;:()\\[\\]{}]', ' ', text)
    text = re.sub('(?<=\\D)-(?=\\D)', ' ', text)
    text = re.sub('(?<=\\D)/(?=\\D)', ' ', text)
    text = re.sub('[^a-z0-9.\\-/ ]', ' ', text)
    text = re.sub('\\s+', ' ', text)
    return text.strip()

def combine_without_duplicate_words(description, specifications):
    desc_tokens = description.split()
    spec_tokens = specifications.split()
    final_tokens = list(desc_tokens)
    existing_tokens = set(desc_tokens)
    for token in spec_tokens:
        if token not in existing_tokens:
            final_tokens.append(token)
            existing_tokens.add(token)
    return ' '.join(final_tokens)

def sorted_token_text(text):
    tokens = text.split()
    tokens = sorted(set(tokens))
    return ' '.join(tokens)
import pandas as pd
import numpy as np
import re
from fuzzywuzzy import fuzz, process
import Levenshtein

def get_block_tokens(text):
    tokens = re.findall('\\b[a-z0-9]+\\b', str(text).lower())
    tokens = [token for token in tokens if token not in generic_words and len(token) >= 2]
    return set(tokens)
TOP_K = 12
MIN_FUZZY_SCORE = 65
MIN_SHARED_TOKENS = 1

def calculate_textual_similarity(text1, text2, description1, description2):
    token_sort_score = fuzz.token_sort_ratio(text1, text2)
    token_set_score = fuzz.token_set_ratio(text1, text2)
    wratio_score = fuzz.WRatio(text1, text2)
    max_length = max(len(text1), len(text2))
    if max_length == 0:
        levenshtein_score = 100
    else:
        distance = Levenshtein.distance(text1, text2)
        levenshtein_score = (1 - distance / max_length) * 100
    description_score = fuzz.token_set_ratio(description1, description2)
    textual_similarity = token_sort_score * 0.3 + token_set_score * 0.3 + wratio_score * 0.15 + levenshtein_score * 0.1 + description_score * 0.15
    return round(textual_similarity, 2)
import re
import pandas as pd
import numpy as np

def extract_attributes(text):
    text = str(text).lower()
    attributes = {'material': [], 'material_type': [], 'size': [], 'dimensions': [], 'thickness': [], 'grade': [], 'standards': [], 'pressure': [], 'voltage': [], 'current': [], 'power': [], 'frequency': [], 'speed': [], 'bearing': [], 'schedule': [], 'generic_numbers_units': []}
    material_patterns = ['\\bcarbon\\s+steel\\b', '\\bstainless\\s+steel\\b', '\\bcast\\s+iron\\b', '\\bductile\\s+iron\\b', '\\bgalvanized\\s+iron\\b', '\\bgalvanized\\s+steel\\b', '\\bmild\\s+steel\\b', '\\balloy\\s+steel\\b', '\\bhigh\\s+speed\\s+steel\\b', '\\bbrass\\b', '\\bcopper\\b', '\\baluminium\\b', '\\baluminum\\b', '\\bstainless\\b', '\\bsteel\\b', '\\biron\\b']
    for pattern in material_patterns:
        matches = re.findall(pattern, text)
        for value in matches:
            value = value.strip()
            if value == 'steel':
                if 'carbon steel' in text or 'stainless steel' in text:
                    continue
            if value not in attributes['material']:
                attributes['material'].append(value)
    material_type_patterns = ['\\bdistribution\\s+transformer\\b', '\\bpower\\s+transformer\\b', '\\bcurrent\\s+transformer\\b', '\\bpotential\\s+transformer\\b', '\\bcontrol\\s+transformer\\b', '\\btransformer\\b', '\\bgate\\s+valve\\b', '\\bglobe\\s+valve\\b', '\\bball\\s+valve\\b', '\\bbutterfly\\s+valve\\b', '\\bcheck\\s+valve\\b', '\\bsafety\\s+valve\\b', '\\bcontrol\\s+valve\\b', '\\bneedle\\s+valve\\b', '\\bvalve\\b', '\\bflow\\s+meter\\b', '\\bflow\\s+transmitter\\b', '\\bpressure\\s+gauge\\b', '\\bpressure\\s+transmitter\\b', '\\btemperature\\s+gauge\\b', '\\btemperature\\s+transmitter\\b', '\\bmccb\\b', '\\bmcb\\b', '\\bacb\\b', '\\bcontactor\\b', '\\boverload\\s+relay\\b', '\\brelay\\b', '\\bled\\s+flood\\s+light\\b', '\\bled\\s+light\\b', '\\bflood\\s+light\\b', '\\bluminaire\\b', '\\bmotor\\s+control\\s+centre\\b', '\\bmotor\\s+control\\s+center\\b', '\\bcontrol\\s+panel\\b', '\\bswitchboard\\b', '\\bpanel\\b', '\\bgenset\\b', '\\bgenerator\\b', '\\bmotor\\b', '\\bpump\\b', '\\bcompressor\\b', '\\bpipe\\b', '\\bplate\\b', '\\bflange\\b', '\\bgasket\\b', '\\bbearing\\b']
    for pattern in material_type_patterns:
        matches = re.findall(pattern, text)
        for value in matches:
            value = value.strip()
            if value not in attributes['material_type']:
                attributes['material_type'].append(value)
    size_values = []
    for m in re.finditer('\\bdn\\s*[-:]?\\s*(\\d+(?:\\.\\d+)?)\\b', text):
        size_values.append(f'dn{float(m.group(1)):g}')
    for m in re.finditer('(\\d+(?:\\.\\d+)?)\\s*(?:inch|inches|")\\b', text):
        size_values.append(f'{float(m.group(1)):g}inch')
    attributes['size'] = list(dict.fromkeys(size_values))
    dimension_patterns = ['\\b\\d+(?:\\.\\d+)?\\s*x\\s*\\d+(?:\\.\\d+)?\\s*x\\s*\\d+(?:\\.\\d+)?\\s*mm\\b', '\\b\\d+(?:\\.\\d+)?\\s*x\\s*\\d+(?:\\.\\d+)?\\s*mm\\b', '\\b\\d+(?:\\.\\d+)?\\s*x\\s*\\d+(?:\\.\\d+)?\\s*cm\\b', '\\b\\d+(?:\\.\\d+)?\\s*x\\s*\\d+(?:\\.\\d+)?\\s*m\\b']
    dimension_values = []
    for pattern in dimension_patterns:
        for m in re.finditer(pattern, text):
            value = re.sub('\\s+', '', m.group(0))
            if value not in dimension_values:
                dimension_values.append(value)
    attributes['dimensions'] = dimension_values
    thickness_values = []
    thickness_patterns = ['\\bthickness\\s*[:\\-]?\\s*(\\d+(?:\\.\\d+)?)\\s*mm\\b', '\\b(\\d+(?:\\.\\d+)?)\\s*mm\\s*(?:thick|thk)\\b', '\\bthk\\s*[:\\-]?\\s*(\\d+(?:\\.\\d+)?)\\s*mm\\b']
    for pattern in thickness_patterns:
        for m in re.finditer(pattern, text):
            if m.lastindex:
                value = float(m.group(1))
                thickness_values.append(f'{value:g}mm')
    attributes['thickness'] = list(dict.fromkeys(thickness_values))
    grade_patterns = ['\\bis\\s*[-:]?\\s*(\\d{3,5})\\b', '\\bss\\s*[-:]?\\s*(\\d{3})\\b', '\\bsa\\s*[-:]?\\s*(\\d{3,5})\\b', '\\ben\\s*[-:]?\\s*(\\d{2,5})\\b', '\\bastm\\s*[-:]?\\s*([a-z]\\s*\\d{2,5})\\b']
    grade_values = []
    for pattern in grade_patterns:
        for m in re.finditer(pattern, text):
            value = re.sub('\\s+', '', m.group(0))
            if value not in grade_values:
                grade_values.append(value)
    attributes['grade'] = grade_values
    standard_patterns = ['\\bis\\s*[-:]?\\s*\\d{3,6}\\b', '\\bastm\\s+[a-z]?\\s*\\d{2,6}\\b', '\\biso\\s*[-:]?\\s*\\d{3,6}\\b', '\\biec\\s*[-:]?\\s*\\d{3,6}\\b']
    standard_values = []
    for pattern in standard_patterns:
        for m in re.finditer(pattern, text):
            value = re.sub('\\s+', '', m.group(0))
            if value not in standard_values:
                standard_values.append(value)
    attributes['standards'] = standard_values
    pressure_values = []
    for m in re.finditer('\\bpn\\s*[-:]?\\s*(\\d+(?:\\.\\d+)?)\\b', text):
        pressure_values.append(f'pn{float(m.group(1)):g}')
    for m in re.finditer('\\bclass\\s*[-:]?\\s*(\\d+(?:\\.\\d+)?)\\b', text):
        pressure_values.append(f'class{float(m.group(1)):g}')
    for m in re.finditer('\\b(\\d+(?:\\.\\d+)?)\\s*(bar|pa|kpa|mpa)\\b', text):
        value = float(m.group(1))
        unit = m.group(2)
        pressure_values.append(f'{value:g}{unit}')
    attributes['pressure'] = list(dict.fromkeys(pressure_values))
    voltage_values = []
    for m in re.finditer('(\\d+(?:\\.\\d+)?)\\s*/\\s*(\\d+(?:\\.\\d+)?)\\s*(kv|v)\\b', text):
        value1 = float(m.group(1))
        value2 = float(m.group(2))
        unit = m.group(3).lower()
        voltage_values.append(f'{value1:g}{unit}')
        voltage_values.append(f'{value2:g}{unit}')
    for m in re.finditer('(\\d+(?:\\.\\d+)?)\\s*(kv|v)\\s*/\\s*(\\d+(?:\\.\\d+)?)\\s*(kv|v)\\b', text):
        value1 = float(m.group(1))
        unit1 = m.group(2).lower()
        value2 = float(m.group(3))
        unit2 = m.group(4).lower()
        voltage_values.append(f'{value1:g}{unit1}')
        voltage_values.append(f'{value2:g}{unit2}')
    for m in re.finditer('(?<![\\d./])(\\d+(?:\\.\\d+)?)\\s*(kv|v)\\b', text):
        value = float(m.group(1))
        unit = m.group(2).lower()
        candidate = f'{value:g}{unit}'
        if candidate not in voltage_values:
            voltage_values.append(candidate)
    attributes['voltage'] = list(dict.fromkeys(voltage_values))
    current_values = []
    for m in re.finditer('\\b(\\d+(?:\\.\\d+)?)\\s*(ka|a|amp|amps|ampere|amperes)\\b', text):
        value = float(m.group(1))
        unit = m.group(2)
        if unit == 'ka':
            current_values.append(f'{value:g}ka')
        else:
            current_values.append(f'{value:g}a')
    attributes['current'] = list(dict.fromkeys(current_values))
    power_values = []
    for m in re.finditer('\\b(\\d+(?:\\.\\d+)?)\\s*(mva|kva|mw|kw|w|va)\\b', text):
        value = float(m.group(1))
        unit = m.group(2)
        power_values.append(f'{value:g}{unit}')
    attributes['power'] = list(dict.fromkeys(power_values))
    frequency_values = []
    for m in re.finditer('\\b(\\d+(?:\\.\\d+)?)\\s*hz\\b', text):
        value = float(m.group(1))
        frequency_values.append(f'{value:g}hz')
    attributes['frequency'] = list(dict.fromkeys(frequency_values))
    speed_values = []
    for m in re.finditer('\\b(\\d+(?:\\.\\d+)?)\\s*rpm\\b', text):
        value = float(m.group(1))
        speed_values.append(f'{value:g}rpm')
    attributes['speed'] = list(dict.fromkeys(speed_values))
    bearing_values = []
    for m in re.finditer('\\bbearing\\s*(?:no|number)?\\s*[:\\-]?\\s*(\\d{4,5})\\b', text):
        bearing_values.append(m.group(1))
    if 'bearing' in text:
        for m in re.finditer('\\b(6\\d{3,4}|7\\d{3,4}|62\\d{2}|63\\d{2})\\b', text):
            if m.group(1) not in bearing_values:
                bearing_values.append(m.group(1))
    attributes['bearing'] = list(dict.fromkeys(bearing_values))
    schedule_values = []
    for m in re.finditer('\\bsch(?:edule)?\\s*[-:]?\\s*(\\d+)\\b', text):
        schedule_values.append(f'sch{m.group(1)}')
    attributes['schedule'] = list(dict.fromkeys(schedule_values))
    generic_values = []
    for m in re.finditer('\\b\\d+(?:\\.\\d+)?\\s*(?:mm|cm|m|kg|g|bar|pa|kpa|mpa|kv|v|a|ka|hz|rpm)\\b', text):
        value = re.sub('\\s+', '', m.group(0))
        if value not in generic_values:
            generic_values.append(value)
    attributes['generic_numbers_units'] = generic_values
    return attributes

def compare_attribute_values(values1, values2):
    values1 = set(values1)
    values2 = set(values2)
    if not values1 and (not values2):
        return ('NOT_AVAILABLE', 0.0)
    if not values1 and values2:
        return ('MISSING_IN_MATERIAL_1', 0.0)
    if values1 and (not values2):
        return ('MISSING_IN_MATERIAL_2', 0.0)
    if values1.intersection(values2):
        return ('MATCH', 1.0)
    return ('CONFLICT', 0.0)
import sys
import subprocess
import re
import numpy as np
import pandas as pd
SEMANTIC_MODEL_NAME = 'BAAI/bge-base-en-v1.5'
SEMANTIC_STRONG_THRESHOLD = 85.0
SEMANTIC_PARTIAL_THRESHOLD = 70.0
DESCRIPTION_WEIGHT = 0.4
FULLTEXT_WEIGHT = 0.6

def clean_semantic_text(text):
    if pd.isna(text):
        return ''
    text = str(text).strip()
    text = re.sub('\\s+', ' ', text)
    return text

def create_semantic_text(material, specifications):
    material = clean_semantic_text(material)
    specifications = clean_semantic_text(specifications)
    if material and specifications:
        return f'{material}. Specifications: {specifications}'
    elif material:
        return material
    elif specifications:
        return specifications
    else:
        return ''

def calculate_semantic_similarity(text_1, text_2):
    text_1 = clean_semantic_text(text_1)
    text_2 = clean_semantic_text(text_2)
    if not text_1 or not text_2:
        return np.nan
    embedding_1 = embedding_lookup.get(text_1)
    embedding_2 = embedding_lookup.get(text_2)
    if embedding_1 is None or embedding_2 is None:
        return np.nan
    embedding_1 = np.asarray(embedding_1, dtype=np.float64)
    embedding_2 = np.asarray(embedding_2, dtype=np.float64)
    norm_1 = np.linalg.norm(embedding_1)
    norm_2 = np.linalg.norm(embedding_2)
    if norm_1 == 0.0 or norm_2 == 0.0:
        return np.nan
    cosine_similarity = float(np.dot(embedding_1, embedding_2) / (norm_1 * norm_2))
    score = max(0.0, min(1.0, cosine_similarity)) * 100.0
    return score

def combine_semantic_scores(row):
    description_score = row['Semantic_Description_Score']
    fulltext_score = row['Semantic_FullText_Score']
    if pd.notna(description_score) and pd.notna(fulltext_score):
        return DESCRIPTION_WEIGHT * description_score + FULLTEXT_WEIGHT * fulltext_score
    elif pd.notna(description_score):
        return description_score
    elif pd.notna(fulltext_score):
        return fulltext_score
    else:
        return np.nan

def classify_semantic_result(score):
    if pd.isna(score):
        return 'INSUFFICIENT_SEMANTIC_INFORMATION'
    if score >= SEMANTIC_STRONG_THRESHOLD:
        return 'STRONG_SEMANTIC_MATCH'
    elif score >= SEMANTIC_PARTIAL_THRESHOLD:
        return 'PARTIAL_SEMANTIC_MATCH'
    else:
        return 'LOW_SEMANTIC_MATCH'
import sys
import subprocess
import re
import numpy as np
import pandas as pd

def normalize_spec_value_list(values):
    cleaned = []
    for v in values:
        if v is None:
            continue
        value = str(v).strip()
        if value:
            cleaned.append(value)
    return list(dict.fromkeys(cleaned))

def compare_spec_group(values_1, values_2):
    values_1 = normalize_spec_value_list(values_1)
    values_2 = normalize_spec_value_list(values_2)
    if not values_1 and (not values_2):
        return ('NOT_AVAILABLE', 0.0)
    if not values_1 and values_2:
        return ('MISSING_IN_MATERIAL_1', 0.0)
    if values_1 and (not values_2):
        return ('MISSING_IN_MATERIAL_2', 0.0)
    common = set(values_1).intersection(set(values_2))
    if common:
        return ('COMPATIBLE', 1.0)
    return ('CONFLICT', 0.0)

def pretty_print_table(df, title, cols, max_rows=10):
    print('\n' + title)
    print('-' * len(title))
    if df.empty:
        print('No records.')
        return
    preview = df[cols].head(max_rows).copy()
    for col in preview.columns:
        preview[col] = preview[col].astype(str).str.slice(0, 45)
    print(preview.to_string(index=False, justify='left'))
    print()
import re
import math
import numpy as np
import pandas as pd
CRITICAL_ENGINEERING_ATTRIBUTES = {'voltage', 'current', 'power', 'pressure', 'frequency', 'size', 'dimensions', 'thickness', 'grade'}
MODERATE_ENGINEERING_ATTRIBUTES = {'standards', 'schedule', 'speed', 'bearing', 'material', 'material_type'}
CRITICAL_RULE_PENALTY = 30.0
MODERATE_RULE_PENALTY = 15.0
INCH_TO_DN = {0.5: 15, 0.75: 20, 1.0: 25, 1.25: 32, 1.5: 40, 2.0: 50, 2.5: 65, 3.0: 80, 4.0: 100, 5.0: 125, 6.0: 150, 8.0: 200, 10.0: 250, 12.0: 300, 14.0: 350, 16.0: 400, 18.0: 450, 20.0: 500, 24.0: 600}

def clean_engineering_text(value):
    if value is None:
        return ''
    if pd.isna(value):
        return ''
    text = str(value).lower().strip()
    text = re.sub('\\s+', ' ', text)
    return text

def extract_numeric_values(text):
    text = clean_engineering_text(text)
    if not text:
        return []
    matches = re.findall('(?<![a-z])[-+]?\\d+(?:\\.\\d+)?', text)
    values = []
    for value in matches:
        try:
            values.append(float(value))
        except Exception:
            continue
    return values

def extract_unit_values(text, unit_patterns):
    text = clean_engineering_text(text)
    values = []
    for pattern in unit_patterns:
        matches = re.findall(f'([-+]?\\d+(?:\\.\\d+)?)\\s*{pattern}', text)
        for value in matches:
            try:
                values.append(float(value))
            except Exception:
                continue
    return values

def extract_dn_values(text):
    text = clean_engineering_text(text)
    matches = re.findall('\\bdn\\s*([0-9]+(?:\\.[0-9]+)?)', text)
    values = []
    for value in matches:
        try:
            values.append(float(value))
        except Exception:
            continue
    return values

def extract_inch_values(text):
    text = clean_engineering_text(text)
    values = []
    patterns = ['([-+]?\\d+(?:\\.\\d+)?)\\s*(?:inch|in)\\b', '([-+]?\\d+(?:\\.\\d+)?)\\s*\\"']
    for pattern in patterns:
        matches = re.findall(pattern, text)
        for value in matches:
            try:
                values.append(float(value))
            except Exception:
                continue
    return values

def normalize_size_values(text):
    dn_values = extract_dn_values(text)
    inch_values = extract_inch_values(text)
    normalized = []
    for value in dn_values:
        normalized.append(round(value, 3))
    for value in inch_values:
        nearest = min(INCH_TO_DN.keys(), key=lambda x: abs(x - value))
        tolerance = max(0.05, nearest * 0.05)
        if abs(nearest - value) <= tolerance:
            normalized.append(float(INCH_TO_DN[nearest]))
    return sorted(set(normalized))

def extract_rating_values(text, rating_type):
    text = clean_engineering_text(text)
    patterns = {'power': ['([-+]?\\d+(?:\\.\\d+)?)\\s*kva\\b', '([-+]?\\d+(?:\\.\\d+)?)\\s*mva\\b', '([-+]?\\d+(?:\\.\\d+)?)\\s*kw\\b', '([-+]?\\d+(?:\\.\\d+)?)\\s*mw\\b'], 'voltage': ['([-+]?\\d+(?:\\.\\d+)?)\\s*kv\\b', '([-+]?\\d+(?:\\.\\d+)?)\\s*v\\b'], 'current': ['([-+]?\\d+(?:\\.\\d+)?)\\s*a\\b', '([-+]?\\d+(?:\\.\\d+)?)\\s*amp\\b', '([-+]?\\d+(?:\\.\\d+)?)\\s*amps\\b'], 'pressure': ['([-+]?\\d+(?:\\.\\d+)?)\\s*bar\\b', '([-+]?\\d+(?:\\.\\d+)?)\\s*mpa\\b', '([-+]?\\d+(?:\\.\\d+)?)\\s*psi\\b'], 'frequency': ['([-+]?\\d+(?:\\.\\d+)?)\\s*hz\\b'], 'speed': ['([-+]?\\d+(?:\\.\\d+)?)\\s*rpm\\b'], 'thickness': ['([-+]?\\d+(?:\\.\\d+)?)\\s*mm\\b', '([-+]?\\d+(?:\\.\\d+)?)\\s*cm\\b']}
    values = []
    for pattern in patterns.get(rating_type, []):
        matches = re.findall(pattern, text)
        for value in matches:
            try:
                values.append(float(value))
            except Exception:
                continue
    return values

def normalize_rating_values(text, rating_type):
    text = clean_engineering_text(text)
    values = []
    if rating_type == 'power':
        kva = extract_unit_values(text, ['kva'])
        mva = extract_unit_values(text, ['mva'])
        kw = extract_unit_values(text, ['kw'])
        mw = extract_unit_values(text, ['mw'])
        values.extend(kva)
        values.extend((value * 1000.0 for value in mva))
        values.extend(kw)
        values.extend((value * 1000.0 for value in mw))
    elif rating_type == 'voltage':
        kv = extract_unit_values(text, ['kv'])
        v = extract_unit_values(text, ['v'])
        values.extend((value * 1000.0 for value in kv))
        values.extend(v)
    elif rating_type == 'current':
        values.extend(extract_unit_values(text, ['a', 'amp', 'amps']))
    elif rating_type == 'pressure':
        bar = extract_unit_values(text, ['bar'])
        mpa = extract_unit_values(text, ['mpa'])
        psi = extract_unit_values(text, ['psi'])
        values.extend(bar)
        values.extend((value * 10.0 for value in mpa))
        values.extend((value * 0.0689476 for value in psi))
    elif rating_type == 'frequency':
        values.extend(extract_unit_values(text, ['hz']))
    elif rating_type == 'speed':
        values.extend(extract_unit_values(text, ['rpm']))
    elif rating_type == 'thickness':
        mm = extract_unit_values(text, ['mm'])
        cm = extract_unit_values(text, ['cm'])
        values.extend(mm)
        values.extend((value * 10.0 for value in cm))
    return sorted(set((round(v, 6) for v in values)))

def values_are_equal(values_1, values_2, tolerance=0.001):
    if not values_1 or not values_2:
        return False
    for value_1 in values_1:
        for value_2 in values_2:
            difference = abs(value_1 - value_2)
            scale = max(abs(value_1), abs(value_2), 1.0)
            if difference / scale <= tolerance:
                return True
    return False

def values_have_conflict(values_1, values_2, tolerance=0.001):
    if not values_1 or not values_2:
        return False
    return not values_are_equal(values_1, values_2, tolerance)

def extract_material_keywords(text):
    text = clean_engineering_text(text)
    material_keywords = ['stainless steel', 'carbon steel', 'alloy steel', 'mild steel', 'cast iron', 'ductile iron', 'wrought iron', 'copper', 'aluminium', 'aluminum', 'brass', 'bronze', 'steel']
    found = []
    for keyword in material_keywords:
        if keyword in text:
            found.append(keyword)
    return sorted(set(found))

def extract_grade_values(text):
    text = clean_engineering_text(text)
    patterns = ['\\bis\\s*\\d+[a-z]*\\b', '\\basme\\s*[a-z0-9\\-]+\\b', '\\bapi\\s*[a-z0-9\\-]+\\b', '\\bastm\\s*[a-z0-9\\-]+\\b', '\\bss\\s*\\d+[a-z]*\\b', '\\bsa\\s*\\d+[a-z]*\\b', '\\b[a-z]{1,4}\\s*\\d{2,5}\\b']
    found = []
    for pattern in patterns:
        matches = re.findall(pattern, text)
        found.extend((match.strip() for match in matches))
    return sorted(set(found))

def extract_schedule_values(text):
    text = clean_engineering_text(text)
    matches = re.findall('\\bsch(?:edule)?\\s*([0-9]+(?:\\.[0-9]+)?)', text)
    return sorted(set(matches))

def engineering_rule_check(material_1, specifications_1, material_2, specifications_2):
    text_1 = clean_engineering_text(f'{material_1} {specifications_1}')
    text_2 = clean_engineering_text(f'{material_2} {specifications_2}')
    violations = []
    critical_violations = []
    moderate_violations = []
    passed_rules = []
    size_1 = normalize_size_values(text_1)
    size_2 = normalize_size_values(text_2)
    if size_1 and size_2:
        if values_are_equal(size_1, size_2):
            passed_rules.append('size_equivalence')
        else:
            message = f'Size mismatch: {size_1} vs {size_2}'
            violations.append(message)
            critical_violations.append(message)
    power_1 = normalize_rating_values(text_1, 'power')
    power_2 = normalize_rating_values(text_2, 'power')
    if power_1 and power_2:
        if values_are_equal(power_1, power_2):
            passed_rules.append('power_rating')
        else:
            message = f'Power rating mismatch: {power_1} vs {power_2}'
            violations.append(message)
            critical_violations.append(message)
    voltage_1 = normalize_rating_values(text_1, 'voltage')
    voltage_2 = normalize_rating_values(text_2, 'voltage')
    if voltage_1 and voltage_2:
        if values_are_equal(voltage_1, voltage_2):
            passed_rules.append('voltage_rating')
        else:
            message = f'Voltage mismatch: {voltage_1} vs {voltage_2}'
            violations.append(message)
            critical_violations.append(message)
    current_1 = normalize_rating_values(text_1, 'current')
    current_2 = normalize_rating_values(text_2, 'current')
    if current_1 and current_2:
        if values_are_equal(current_1, current_2):
            passed_rules.append('current_rating')
        else:
            message = f'Current rating mismatch: {current_1} vs {current_2}'
            violations.append(message)
            critical_violations.append(message)
    pressure_1 = normalize_rating_values(text_1, 'pressure')
    pressure_2 = normalize_rating_values(text_2, 'pressure')
    if pressure_1 and pressure_2:
        if values_are_equal(pressure_1, pressure_2, tolerance=0.02):
            passed_rules.append('pressure_rating')
        else:
            message = f'Pressure mismatch: {pressure_1} vs {pressure_2}'
            violations.append(message)
            critical_violations.append(message)
    frequency_1 = normalize_rating_values(text_1, 'frequency')
    frequency_2 = normalize_rating_values(text_2, 'frequency')
    if frequency_1 and frequency_2:
        if values_are_equal(frequency_1, frequency_2):
            passed_rules.append('frequency')
        else:
            message = f'Frequency mismatch: {frequency_1} vs {frequency_2}'
            violations.append(message)
            moderate_violations.append(message)
    thickness_1 = normalize_rating_values(text_1, 'thickness')
    thickness_2 = normalize_rating_values(text_2, 'thickness')
    if thickness_1 and thickness_2:
        if values_are_equal(thickness_1, thickness_2):
            passed_rules.append('thickness')
        else:
            message = f'Thickness mismatch: {thickness_1} mm vs {thickness_2} mm'
            violations.append(message)
            critical_violations.append(message)
    materials_1 = extract_material_keywords(text_1)
    materials_2 = extract_material_keywords(text_2)
    if materials_1 and materials_2:
        if set(materials_1).intersection(set(materials_2)):
            passed_rules.append('material_family')
        else:
            message = f'Material family mismatch: {materials_1} vs {materials_2}'
            violations.append(message)
            critical_violations.append(message)
    grades_1 = extract_grade_values(text_1)
    grades_2 = extract_grade_values(text_2)
    if grades_1 and grades_2:
        if set(grades_1).intersection(set(grades_2)):
            passed_rules.append('grade_standard')
        else:
            message = f'Grade/standard mismatch: {grades_1} vs {grades_2}'
            violations.append(message)
            moderate_violations.append(message)
    schedule_1 = extract_schedule_values(text_1)
    schedule_2 = extract_schedule_values(text_2)
    if schedule_1 and schedule_2:
        if set(schedule_1).intersection(set(schedule_2)):
            passed_rules.append('pipe_schedule')
        else:
            message = f'Pipe schedule mismatch: {schedule_1} vs {schedule_2}'
            violations.append(message)
            moderate_violations.append(message)
    violation_count = len(violations)
    critical_count = len(critical_violations)
    moderate_count = len(moderate_violations)
    penalty = critical_count * CRITICAL_RULE_PENALTY + moderate_count * MODERATE_RULE_PENALTY
    engineering_score = max(0.0, 100.0 - penalty)
    if critical_count > 0:
        engineering_result = 'ENGINEERING_RULE_CONFLICT'
    elif engineering_score >= 85.0:
        engineering_result = 'STRONG_ENGINEERING_COMPATIBILITY'
    elif engineering_score >= 60.0:
        engineering_result = 'PARTIAL_ENGINEERING_COMPATIBILITY'
    elif violation_count > 0:
        engineering_result = 'ENGINEERING_RULE_CONFLICT'
    else:
        engineering_result = 'INSUFFICIENT_ENGINEERING_INFORMATION'
    if violations:
        engineering_reason = '; '.join(violations)
    elif passed_rules:
        engineering_reason = 'No engineering rule violation detected'
    else:
        engineering_reason = 'Insufficient engineering information'
    return {'Engineering_Rule_Score': round(engineering_score, 2), 'Engineering_Rule_Result': engineering_result, 'Engineering_Rule_Violation_Count': violation_count, 'Engineering_Rule_Critical_Violation_Count': critical_count, 'Engineering_Rule_Moderate_Violation_Count': moderate_count, 'Engineering_Rule_Violations': '; '.join(violations), 'Engineering_Rule_Reason': engineering_reason, 'Engineering_Rules_Passed': ', '.join(passed_rules)}