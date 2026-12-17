"""Reopen the scene and sample the exported Elite Runner."""
from pathlib import Path
import sys
HERE = Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'elite-tools'))
from check import validate
validate(HERE,'EliteRunner',7,1.1,1,0.55)
