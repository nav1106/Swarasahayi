import os
import sys

os.environ["FAKE_MODELS"] = "1"
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
