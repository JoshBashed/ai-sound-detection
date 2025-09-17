'use strict';

import express from 'express';
import { z } from 'zod';
import { appEnv } from './appEnv.js';
import { db } from './db.js';

class DeviceUpdateEventListener {
    /**
     * @type {Map<number, Map<string, () => void>>}
     */
    listeners = new Map();

    /**
     * Add a listener for device updates
     * @param {number} deviceId The device ID to listen for
     * @param {() => void} callback The callback to invoke on update
     * @returns {string} The listener ID
     */
    addListener(deviceId, callback) {
        if (!this.listeners.has(deviceId)) {
            this.listeners.set(deviceId, new Map());
        }
        const listenerId = crypto.randomUUID();
        this.listeners.get(deviceId).set(listenerId, callback);
        return listenerId;
    }

    /**
     * Remove a listener
     * @param {number} deviceId The device ID
     * @param {string} listenerId The listener ID to remove
     * @returns {void}
     */
    removeListener(deviceId, listenerId) {
        if (!this.listeners.has(deviceId)) return;
        this.listeners.get(deviceId).delete(listenerId);
        if (this.listeners.get(deviceId).size === 0) {
            this.listeners.delete(deviceId);
        }
    }

    /**
     * Notify listeners of a device update
     * @param {number} deviceId The device ID that was updated
     * @returns {void}
     */
    notify(deviceId) {
        if (!this.listeners.has(deviceId)) return;
        for (const callback of this.listeners.get(deviceId).values()) {
            try {
                callback();
            } catch (e) {
                console.error('Error in device update listener:', e);
            }
        }
    }
}
const deviceUpdateEventListener = new DeviceUpdateEventListener();

const ErrorSchema = z.object({
    message: z.string(),
});

/**
 * @template T
 * @param {T} data
 */
const CREATE_RESPONSE_SCHEMA = (dataSchema) => z.discriminatedUnion('status', [
    z.object({
        status: z.literal('ok'),
        data: dataSchema,
    }),
    z.object({
        status: z.literal('error'),
        error: ErrorSchema,
    }),
]);

/**
 * Parse and validate JSON body
 * @template T
 * @param {express.Request} req
 * @param {T} schema
 * @returns {[true, z.infer<T>] | [false, string]}
 */
const parseJsonBody = (req, schema) => {
    if (!(req.body instanceof Buffer)) {
        return [false, 'Invalid body'];
    }
    let bodyData;
    try {
        bodyData = JSON.parse(req.body.toString('utf-8'));
    } catch (e) {
        return [false, 'Invalid JSON'];
    }
    const result = schema.safeParse(bodyData);
    if (!result.success) {
        return [false, 'Invalid data'];
    }
    return [true, result.data];
};

/**
 * Encode response
 * @template T
 * @param {express.Response} res
 * @param {T} schema
 * @param {z.infer<T>} response
 * @return {void}
 */
const encodeResponse = (res, _schema, response) => {
    // Encode response as JSON
    res.setHeader('Content-Type', 'application/json');
    res.send(JSON.stringify(response));
    res.end();
}

const app = express();
app.use(express.raw({ type: 'application/json' }));

app.use(express.static(appEnv.staticDir));

const api = express.Router();

const CreateDeviceSchema = z.object({
    name: z.string().min(1).max(20),
});
const CreateDeviceResponseSchema = CREATE_RESPONSE_SCHEMA(z.object({
    id: z.number().int(),
    name: z.string().min(1).max(20),
    key: z.uuid(),
}));
api.post('/createDevice', (req, res) => {
    const [isValid, dataOrError] = parseJsonBody(req, CreateDeviceSchema);
    if (!isValid) return encodeResponse(res, CreateDeviceResponseSchema, {
        status: 'error',
        error: { message: dataOrError },
    });

    // Query the db to check if the lowercase name already exists
    const existing = db.prepare('SELECT name FROM devices WHERE LOWER(name) = LOWER(?)')
        .all(dataOrError.name.trim());
    if (existing.length > 0) {
        return encodeResponse(res, CreateDeviceResponseSchema, {
            status: 'error',
            error: { message: 'Device name already exists' },
        });
    }

    // Insert the new device
    const key = crypto.randomUUID();
    const result = db.prepare('INSERT INTO devices (name, key) VALUES (?, ?)')
        .run(dataOrError.name.trim(), key);
    if (result.changes !== 1) {
        return encodeResponse(res, CreateDeviceResponseSchema, {
            status: 'error',
            error: { message: 'Failed to create device' },
        });
    }
    
    return encodeResponse(res, CreateDeviceResponseSchema, {
        status: 'ok',
        data: {
            id: result.lastInsertRowid,
            name: dataOrError.name,
            key: key,
        },
    });
});

const ListDevicesResponseSchema = CREATE_RESPONSE_SCHEMA(z.array(z.object({
    id: z.number().int(),
    name: z.string().min(1).max(20),
    lastSeenAt: z.number().nullable(),
    createdAt: z.number(),
})));
api.post('/listDevices', (req, res) => {
    const devices = db.prepare('SELECT id, name, last_seen_at, created_at FROM devices').all();
    return encodeResponse(res, ListDevicesResponseSchema, {
        status: 'ok',
        data: devices.map(d => ({ id: d.id, name: d.name, lastSeenAt: d.last_seen_at, createdAt: d.created_at })),
    });
});

const GetDeviceSchema = z.object({
    id: z.number().int(),
});
const GetDeviceResponseSchema = CREATE_RESPONSE_SCHEMA(z.object({
    id: z.number().int(),
    name: z.string().min(1).max(20),
    lastSeenAt: z.number().optional(),
    createdAt: z.number(),
}).optional());
api.post('/getDevice', (req, res) => {
    const [isValid, dataOrError] = parseJsonBody(req, GetDeviceSchema);
    if (!isValid) return encodeResponse(res, GetDeviceResponseSchema, {
        status: 'error',
        error: { message: dataOrError },
    });

    const device = db.prepare('SELECT id, name, last_seen_at, created_at FROM devices WHERE id = ?')
        .get(dataOrError.id);
    if (!device) {
        return encodeResponse(res, GetDeviceResponseSchema, {
            status: 'ok',
            data: undefined,
        });
    }

    return encodeResponse(res, GetDeviceResponseSchema, {
        status: 'ok',
        data: {
            id: device.id,
            name: device.name,
            lastSeenAt: device.last_seen_at,
            createdAt: device.created_at,
        },
    });
});

const PollDeviceUpdatesSchema = z.object({
    id: z.number().int(),
    lastEventTimestamp: z.number().optional(),
});
const PollDeviceUpdatesResponseSchema = CREATE_RESPONSE_SCHEMA(z.object({
    lastSeenAt: z.number().optional(),
    events: z.array(z.object({
        id: z.number().int(),
        data: z.array(z.string()),
        createdAt: z.number(),
    })),
}));

api.post('/pollDeviceUpdates', (req, res) => {
    const [isValid, dataOrError] = parseJsonBody(req, PollDeviceUpdatesSchema);
    if (!isValid) return encodeResponse(res, PollDeviceUpdatesResponseSchema, {
        status: 'error',
        error: { message: dataOrError },
    });
    // Check for any events for the device where the created_at is greater than lastEventTimestamp
    const events = db.prepare('SELECT id, data, created_at FROM events WHERE device_id = ? AND created_at > ? ORDER BY created_at ASC')
        .all(dataOrError.id, dataOrError.lastEventTimestamp ?? 0);
    if (events.length !== 0) {
        const lastSeenAt = db.prepare('SELECT last_seen_at FROM devices WHERE id = ?')
            .get(dataOrError.id)?.last_seen_at;
        return encodeResponse(res, PollDeviceUpdatesResponseSchema, {
            status: 'ok',
            data: {
                lastSeenAt: lastSeenAt ?? undefined,
                events: events.map(e => ({
                    id: e.id,
                    data: JSON.parse(e.data),
                    createdAt: e.created_at,
                })),
            },
        });
    }

    // Timeout id
    let cancelled = false;
    /** @type {null | NodeJS.Timeout} */
    let timeoutId = null;
    /** @type {string | null} */
    let listenerId = null;

    // Listen for updates
    listenerId = deviceUpdateEventListener.addListener(dataOrError.id, () => {
        if (cancelled) return;
        cancelled = true;
        if (timeoutId) clearTimeout(timeoutId);
        if (listenerId) deviceUpdateEventListener.removeListener(dataOrError.id, listenerId);
        const lastSeenAt = db.prepare('SELECT last_seen_at FROM devices WHERE id = ?')
            .get(dataOrError.id)?.last_seen_at;
        const events = db.prepare('SELECT id, data, created_at FROM events WHERE device_id = ? AND created_at > ? ORDER BY created_at ASC')
            .all(dataOrError.id, dataOrError.lastEventTimestamp ?? 0);
        return encodeResponse(res, PollDeviceUpdatesResponseSchema, {
            status: 'ok',
            data: {
                lastSeenAt: lastSeenAt ?? undefined,
                events: events.map(e => ({
                    id: e.id,
                    data: JSON.parse(e.data),
                    createdAt: e.created_at,
                })),
            },
        });
    });

    // Set a timeout to remove the listener after 25 seconds
    timeoutId = setTimeout(() => {
        if (cancelled) return;
        cancelled = true;
        if (listenerId) deviceUpdateEventListener.removeListener(dataOrError.id, listenerId);
         const lastSeenAt = db.prepare('SELECT last_seen_at FROM devices WHERE id = ?')
            .get(dataOrError.id)?.last_seen_at;
        return encodeResponse(res, PollDeviceUpdatesResponseSchema, {
            status: 'ok',
            data: {
                lastSeenAt: lastSeenAt ?? undefined,
                events: [],
            },
        });
    }, 25 * 1000);
});

const PublishDeviceEventSchema = z.object({
    id: z.number().int(),
    key: z.uuid(),
    data: z.array(z.string().max(20)).max(10),
});
const PublishDeviceEventResponseSchema = CREATE_RESPONSE_SCHEMA(z.object({}));
api.post('/publishDeviceEvent', (req, res) => {
    const [isValid, dataOrError] = parseJsonBody(req, PublishDeviceEventSchema);
    if (!isValid) return encodeResponse(res, PublishDeviceEventResponseSchema, {
        status: 'error',
        error: { message: dataOrError },
    });

    // Validate device ID and key
    const device = db.prepare('SELECT id FROM devices WHERE id = ? AND key = ?')
        .get(dataOrError.id, dataOrError.key);
    if (!device) {
        return encodeResponse(res, PublishDeviceEventResponseSchema, {
            status: 'error',
            error: { message: 'Invalid device ID or key' },
        });
    }

    // Insert the event
    if (dataOrError.data.length !== 0) {
        const insert = db.prepare('INSERT INTO events (device_id, data) VALUES (?, ?)');
        insert.run(dataOrError.id, JSON.stringify(dataOrError.data));
    }

    // Update the device's last_seen_at
    const update = db.prepare('UPDATE devices SET last_seen_at = strftime(\'%s\', \'now\') WHERE id = ?');
    update.run(dataOrError.id);

    // Notify listeners
    if (dataOrError.data.length !== 0)
        deviceUpdateEventListener.notify(dataOrError.id);

    return encodeResponse(res, PublishDeviceEventResponseSchema, {
        status: 'ok',
        data: {},
    });
});

app.use('/api', api);

app.listen(appEnv.port, () => {
    console.log(`Server is running on http://localhost:${appEnv.port}`);
});
