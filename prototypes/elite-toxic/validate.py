"""Reopen the scene and sample the exported Elite Toxic."""
from pathlib import Path
import sys
HERE = Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'elite-tools'))
from check import validate
validate(HERE,'EliteToxic',12,1.2,2,0.65,sac=True)
