# Server

This directory contains the server-side code for managing devices and receiving reports from them.

## Setup

1. Ensure you have Node.js and pnpm installed on your machine.
2. Navigate to the `server` directory:

   ```bash
   cd server
   ```
3. Install the dependencies using pnpm:

   ```bash
   pnpm install
   ```
4. Build the project:

   ```bash
   pnpm build
   ```
5. Start the server:
    ```bash
    pnpm start
    ```

## API Endpoints

- `POST /api/createDevice`: Create a new device.
- `POST /api/listDevices`: List all registered devices.
- `POST /api/getDevice`: Get details of a specific device.
- `POST /api/pollDeviceUpdates`: Poll for updates from a device.
- `POST /api/publishDeviceEvents`: Publish events from a device.
