"""Allow `python -m atomistic_studio` CLI execution."""

from .cli import main

if __name__ == "__main__":
    raise SystemExit(main())
