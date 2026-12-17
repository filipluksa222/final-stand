"""Reopen the scene and sample the exported Elite Brute."""
from pathlib import Path
import sys
HERE = Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'elite-tools'))
from check import validate
validate(HERE,'EliteBrute',18,1.6,2,0.7)
