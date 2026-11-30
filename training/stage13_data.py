"""Filter overlap before fitting and keep multilingual scenario variants together."""

from collections import Counter, defaultdict
from hashlib import sha256
import random
import re
import unicodedata

from stage13_bundle import CONFIG

OVERLAP = 0.82
SCRIPT_CUES = (
    ('otp', 'o t p', 'ओटीपी', 'ओ टी पी'),
    ('trai', 'tee are eye', 'ट्राई', 'टी आर आई'),
    ('sim', 'सिम', 'सीम'),
    ('cash', 'kash', 'कैश'),
    ('courier', 'kurier', 'कूरियर'),
    ('police', 'pulis', 'पुलिस'),
    ('fee', 'fi', 'फीस'),
    ('upi', 'you pee eye', 'यूपीआई'),
    ('parcel', 'parsal', 'पार्सल'),
    ('recharge', 'rechaarj', 'रिचार्ज'),
    ('challan', 'chalan', 'चालान'),
    ('payment', 'pehment', 'पेमेंट'),
)
CONTEXT = {'no', 'not', 'never', 'dont', 'don’t', "don't", 'without', 'warning', 'scam',
           'said', 'reported', 'quote', 'news', 'nahi', 'nahin', 'mat', 'bina', 'khabar',
           'नहीं', 'मत', 'बिना', 'खबर', 'कहा', 'चेतावनी', 'न'}


def form(row):
    return 'message' if 'message-' in row['id'] or row['id'].startswith('stage12-') else 'call'


def normalize(text):
    text = unicodedata.normalize('NFKC', text).casefold()
    return ' '.join(''.join(char if unicodedata.category(char)[0] in 'LMN' else ' ' for char in text).split())


def near_duplicates(rows, reference):
    """Find normalised exact matches and Jaccard >= .82 on unique char 4/5-grams."""
    from sklearn.feature_extraction.text import CountVectorizer

    left = [normalize(row['text']) for row in rows]
    right = [normalize(row['text']) for row in reference]
    vectorizer = CountVectorizer(analyzer='char', ngram_range=(4, 5), binary=True, dtype='int32')
    vectors = vectorizer.fit_transform(left + right)
    train = vectors[:len(left)]
    overlaps = vectors[len(left):] @ train.T
    sizes = vectors.getnnz(axis=1)
    exact = defaultdict(list)
    for index, string in enumerate(left):
        exact[string].append(index)
    results = []
    for index, row in enumerate(reference):
        matching = [(j, 1.0) for j in exact.get(right[index], [])]
        start, end = overlaps.indptr[index:index + 2]
        for j, shared in zip(overlaps.indices[start:end], overlaps.data[start:end], strict=True):
            similarity = shared / (sizes[len(left) + index] + sizes[j] - shared)
            if similarity >= OVERLAP and right[index] != left[j]:
                matching.append((int(j), float(similarity)))
        results.extend({'row': rows[j]['id'], 'reference': row['id'], 'overlap': round(similarity, 5),
                        'exact': left[j] == right[index]} for j, similarity in matching)
    return results


def prepared_data(train, validation, held_out):
    train_ids = set()
    validation_ids = set()
    report = {}
    for name, rows in held_out.items():
        train_pairs = near_duplicates(train, rows)
        validation_pairs = near_duplicates(validation, rows)
        report[name] = {'training': train_pairs, 'validation': validation_pairs}
        train_ids.update(pair['row'] for pair in train_pairs)
        validation_ids.update(pair['row'] for pair in validation_pairs)
    filtered_train = [row for row in train if row['id'] not in train_ids]
    validation_groups = {scenario(row) for row in validation if row['id'] in validation_ids}
    possible_validation = [row for row in validation if scenario(row) not in validation_groups]
    validation_overlap = near_duplicates(filtered_train, possible_validation)
    excluded_train = {pair['row'] for pair in validation_overlap}
    return ([row for row in filtered_train if row['id'] not in excluded_train], possible_validation,
            {'threshold': OVERLAP, 'perHeldOutSet': report, 'trainingRemoved': len(train_ids | excluded_train),
             'validationRemoved': len(validation) - len(possible_validation),
             'trainingVsValidation': validation_overlap})


def scenario(row):
    # Each group contains both forms, all three scripts and both labels.
    match = re.fullmatch(r'stage13-ft-val-(?:call|message)-(.+)-(\d+)-(?:en|hideva|hilatn)-(?:scam|safe)-\d+', row['id'])
    if not match:
        raise ValueError(f'Invalid grouped validation ID: {row["id"]}')
    return match.groups()


def validation_partitions(rows):
    groups = defaultdict(lambda: defaultdict(list))
    for row in rows:
        category, variant = scenario(row)
        groups[category][variant].append(row)
    if set(groups) != set(CONFIG['categories']):
        raise ValueError('Validation categories are incomplete')
    result = ([], [], [])
    for category, by_variant in sorted(groups.items()):
        variants = sorted(by_variant)
        if len(variants) < 3:
            raise ValueError(f'Fewer than three independent validation groups for {category}')
        random.Random(f'{CONFIG["seed"]}:{category}').shuffle(variants)
        for i, variant in enumerate(variants):
            result[i % len(result)].extend(by_variant[variant])
    return result


def augment(row):
    """Make one deterministic, intent-preserving view of a selected training call."""
    randomizer = random.Random(f'{CONFIG["seed"]}:{row["id"]}')
    if form(row) != 'call' or randomizer.random() >= CONFIG['augmentationFraction']:
        return None
    words = normalize(row['text']).split()
    if len(words) < 4:
        return None
    protected = [i for i, word in enumerate(words) if word in CONTEXT]
    # Crop longer windows only if all explicit negation and quotation context stays.
    width = min(len(words), randomizer.randint(4, 12))
    candidates = [i for i in range(len(words) - width + 1)
                  if all(i <= cue < i + width for cue in protected)]
    if candidates:
        offset = randomizer.choice(candidates)
        words = words[offset:offset + width]
    if len(words) > 4:
        fillers = [i for i, word in enumerate(words)
                   if word in {'uh', 'um', 'please', 'ji', 'haan', 'hello', 'जी', 'हाँ', 'हेलो', 'कृपया'}]
        if fillers:
            words.pop(randomizer.choice(fillers))
    cues = {word: options for options in SCRIPT_CUES for word in options if ' ' not in word}
    text = ' '.join(randomizer.choice(cues[word]) if word in cues and randomizer.random() < .45
                    else word for word in words)
    return {**row, 'text': text, 'id': row['id'] + '-asr-aug'} if text != row['text'] else None


def distributions(rows):
    counts = Counter((category, row['label']) for row in rows for category in row['categories'])
    return {category: {label: counts[category, label] for label in ('scam', 'safe')}
            for category in CONFIG['categories']}
