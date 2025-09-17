# Device

This is the device component of the coding-server-final project.

## Installation

UV is required. 
```bash
uv sync
```

Edit the `config.json` file to set your device ID, key, and other parameters.

Finally run the device server:

```bash
uv run main.py
```

## Additional Information

You will need to provide your own trained model file named `model.keras` in the device directory. The model should be compatible with the input shape defined in `main.py`.
