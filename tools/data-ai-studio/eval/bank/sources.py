"""Where the bank's files come from: public GitHub repositories, pinned to a commit, with their licences.

Every repository here is a TEST repository: Sahil Lab Data AI never trains on it (see SPLIT, and
tools/sahil-lab-data-ai/real_tables.py, whose sources are all TRAIN repositories). No dataset may appear on both sides,
and check_split() in build.py fails the build if one does.

Skipped, and why:
  nytimes/covid-19-data   licence allows non-commercial use only (the studio is meant to earn later)
  mwaskom/seaborn-data    no licence in the repository
  fivethirtyeight/data    already used to train the model, so it is a train repository
  vega/vega-datasets, datasets/*, plotly/datasets   train repositories (real_tables.py)
"""

RAW = "https://raw.githubusercontent.com/{repo}/{sha}/{path}"

# key: (repository, pinned commit, licence)
REPOS = {
    "rdatasets": ("vincentarelbundock/Rdatasets", "1dcc2bf5f955cc1224a3e1307256e1fe86b68dae", "GPL-3.0 (repository); data from the R packages named in each path"),
    "tidytuesday": ("rfordatascience/tidytuesday", "8383fa7db0259757228a67dbe7847a4df3fc64ad", "CC0-1.0"),
    "owid_co2": ("owid/co2-data", "7c2082bcb5a4d340aa8b32a3374c68743848e2b0", "CC BY 4.0"),
    "palmerpenguins": ("allisonhorst/palmerpenguins", "8957207b78d6ccd1b4654a9dd9c9041b657478ab", "CC0-1.0"),
    "pandas": ("pandas-dev/pandas", "d95fd92f3ffcbf4b9a3f1d1bdbc896b739bc8961", "BSD-3-Clause"),
    "haven": ("tidyverse/haven", "464867bb038fe05016ad9adc93cb432aada30337", "MIT"),
    "camelot": ("camelot-dev/camelot", "6fa7efffa7cbe421a0c984b12fcc0c05afbe3008", "MIT (test PDFs are Indian government publications)"),
    "pypdf_samples": ("py-pdf/sample-files", "ef81aaf7595f8662f063375a9cd5cb6671ffb295", "CC BY-SA 4.0"),
    "chinook": ("lerocha/chinook-database", "7f67772503d71ba90f19283c38e93923addb43fa", "MIT"),
    "natural_earth": ("nvkelso/natural-earth-vector", "ca96624a56bd078437bca8184e78163e5039ad19", "Public domain"),
}

# The repositories the model trains on (tools/sahil-lab-data-ai/real_tables.py). Never used in the bank.
TRAIN_REPOS = ["vega/vega-datasets", "fivethirtyeight/data", "datasets/*", "plotly/datasets"]

# Datasets that exist in a train repository under another name. A bank file whose dataset is listed here is refused.
SAME_DATASET = {"gapminder": "vega gapminder.json / plotly gapminder", "penguins": "vega penguins.json"}
