/**
 * Event item
 * @param {HTMLElement} mountRef The mount reference
 * @param {{ id: number, data: string[], createdAt: number }} eventData The event data
 * @returns {() => void} The cleanup function
 */
const EventItem = (mountRef, eventData) => {
    render(
        h('div', 'flex flex-col gap-2', {}, [
            h('div', 'text-zinc-400', {}, (new Date(eventData.createdAt * 1000)).toLocaleString()),
            h('div', 'border-l-2 border-zinc-700 pl-4 flex flex-col gap-1', {}, [
                h('p', 'font-semibold text-zinc-400', {}, 'Detected Data:'),
                h('p', 'font-mono text-sm text-zinc-300', {}, eventData.data.join(', '))
            ])
        ]),
        mountRef
    );
    return () => {}
}

/**
 * Event list for device events
 * @param {HTMLElement} mountRef The mount reference
 * @param {{ updateRef: { current: null | (({ id: number, data: string[], createdAt: number }[]) => void) } }} props The component props
 * @returns {() => void} The cleanup function
 */
const EventList = (mountRef, props) => {
    const listRef = createRef();
    let events = [];

    render(
        h('div', 'flex flex-col gap-4 w-full', {}, [], listRef),
        mountRef
    );

    /**
     * Get an event element
     * @param {{ id: number, data: string[], createdAt: number }} eventData
     * @returns {{ element: HTMLElement, cleanup: () => void }}
     */
    const getEventElement = (eventData) => {
        const parentElement = document.createElement('div');
        parentElement.classList.add('flex');
        const cleanup = EventItem(parentElement, eventData);
        return { element: parentElement, cleanup };
    }

    /**
     * Update the event list
     * @param {Array<{ id: number, data: string[], createdAt: number }>} newEvents
     */
    const updateEvents = (newEvents) => {
        const newEventsSorted = [...newEvents].sort((a, b) => b.createdAt - a.createdAt)
            .map(getEventElement);
        
        // Add new ones to the top
        for (let i = 0; i < newEventsSorted.length; i++) {
            events.push(newEventsSorted[i].cleanup);
            if (i >= events.length || newEventsSorted[i].element !== events[i].element) {
                listRef.current.insertBefore(newEventsSorted[i].element, listRef.current.children[i] || null);
            }
        }
    }
    props.updateRef.current = updateEvents;

    return () => {
        events.forEach(cleanup => cleanup());
        events = [];
        props.updateRef.current = null;
    };
};

/**
 * Device page
 * @param {HTMLElement} mountRef The mount reference
 * @param {{ id: string, name: string, lastSeenAt: number, createdAt: number }} deviceData The device data
 * @returns {() => void} The cleanup function
 */
const DevicePage = (mountRef, deviceData) => {
    const onlineStatusRef = createRef();
    const serverConnectionStatusRef = createRef();
    const eventListMountRef = createRef();
    const eventListUpdateRef = createDataRef(null);
    /** @type {'online' | 'offline'} */
    let activityState = deviceData.lastSeenAt
        ? deviceData.lastSeenAt + 30 > (Date.now() / 1000) ? 'online' : 'offline'
        : 'offline';
    let cancelled = false;
    /** @type {null | number} */
    let timeoutId = null;
    /** @type {number | undefined} */
    let lastEventTimestamp = undefined;
    /** @type {'unknown' | 'connected' | 'error'} */
    let serverConnectionState = 'unknown';
    let serverConnectionError = '';

    render(
        h('div', 'flex flex-col gap-4 w-full', {}, [
            h('div', 'flex flex-col gap-2 w-full', {}, [
                h('h1', 'text-3xl font-bold', {}, '\'' + deviceData.name + '\''),
                h('p', 'font-mono text-sm text-zinc-400', {}, 'Device ID: ' + deviceData.id),
                h('p', 'font-mono text-sm text-zinc-400', {}, 'Created at: ' + (new Date(deviceData.createdAt * 1000)).toLocaleString()),
                h('p', 'font-mono text-sm text-zinc-400', {}, [
                    h('span', '', {}, 'Status: '),
                    h('span', '', {}, '', onlineStatusRef)
                ]),
                h('p', 'font-mono text-sm text-zinc-400', {}, [
                    h('span', '', {}, 'Server Connection Status: '),
                    h('span', '', {}, '', serverConnectionStatusRef)
                ])
            ]),
            h('div', 'flex flex-col gap-4 w-full', {}, [
                h('h2', 'text-2xl font-bold', {}, 'Events'),
                h('div', 'flex flex-col gap-4', {}, [], eventListMountRef)
            ])
        ]),
        mountRef
    );

    const updateOnlineStatus = () => {
        onlineStatusRef.current.textContent = ({
            'online': 'Online',
            'offline': 'Offline',
        })[activityState];
        onlineStatusRef.current.classList.toggle('text-green-400', activityState === 'online');
        onlineStatusRef.current.classList.toggle('text-red-400', activityState === 'offline');
    };

    const updateServerConnectionStatus = () => {
        serverConnectionStatusRef.current.textContent = ({
            'connected': 'Connected',
            'error': 'Error: ' + serverConnectionError,
            'unknown': 'Unknown'
        })[serverConnectionState];
        serverConnectionStatusRef.current.classList.toggle('text-green-400', serverConnectionState === 'connected');
        serverConnectionStatusRef.current.classList.toggle('text-red-400', serverConnectionState === 'error');
        serverConnectionStatusRef.current.classList.toggle('text-zinc-400', serverConnectionState === 'unknown');
    };

    /**
     * 
     * @param {Array<{ id: number, data: string[], createdAt: number }>} events
     * @returns 
     */
    const updateEvents = (events) => {
        if (eventListUpdateRef.current)
            eventListUpdateRef.current(events);
    };

    updateOnlineStatus();
    updateServerConnectionStatus();

    EventList(eventListMountRef.current, { updateRef: eventListUpdateRef });

    const timeoutFn = async () => {
        if (cancelled) return;
        await pollActivity();
        if (serverConnectionState === 'error') {
            serverConnectionError = serverConnectionError + ' (retrying in 5 seconds)';
        }
        updateOnlineStatus();
        updateServerConnectionStatus();
        if (cancelled) return;
        setTimeout(timeoutFn, serverConnectionState === 'connected' ? 1 : 5 * 1000);
    }

    const pollActivity = async () => {
        if (cancelled) return;
        const [success, result] = await apiCall('pollDeviceUpdates', { id: deviceData.id, lastEventTimestamp });
        if (cancelled) return;
        if (!success) {
            serverConnectionState = 'error';
            serverConnectionError = result;
            return;
        }
        if (result.status === 'error') {
            serverConnectionState = 'error';
            serverConnectionError = result.error.message;
            return;
        }
        serverConnectionState = 'connected';
        serverConnectionError = '';
        activityState = result.data.lastSeenAt
            ? result.data.lastSeenAt + 30 > (Date.now() / 1000) ? 'online' : 'offline'
            : 'offline';

        // Find the latest event timestamp
        let latestEvent = undefined;
        for (const event of result.data.events) {
            if (!latestEvent || event.createdAt > latestEvent.createdAt) {
                latestEvent = event;
            }
        }
        if (latestEvent && latestEvent.createdAt) {
            lastEventTimestamp = latestEvent.createdAt;
        }
        updateEvents(result.data.events);
    };

    timeoutFn();
    

    return () => {
        cancelled = true;
        if (timeoutId !== null) clearTimeout(timeoutId);
        timeoutId = null;
    };
};

/**
 * Main application entry point
 * @param {HTMLElement} mountRef The root application element
 * @returns {() => void} The cleanup function
 */
const RootComponent = (mountRef) => {
    const devicePageMount = createRef();
    /** @type {{ id: string, name: string, lastSeenAt: number, createdAt: number } | 'loading' | 'notFound' | 'error'} */
    let deviceData = 'loading';
    let errorData = '';
    /** @type {null | (() => void)} */
    let cleanupFn = null;
    let cancelled = false;

    render(
        h('div', 'w-full max-w-4xl p-8 flex', {}, [], devicePageMount),
        mountRef
    );

    const updateDevice = () => {
        if (cleanupFn) {
            cleanupFn();
            cleanupFn = null;
        }
        removeAllChildren(devicePageMount.current);
        if (deviceData === 'loading' || deviceData === 'notFound') {
            render(
                h('div', 'text-xl font-semibold', {}, [
                    deviceData === 'loading' ? 'Loading...' : 'Device not found'
                ]),
                devicePageMount.current
            );
            return; 
        } else if (deviceData === 'error') {
            render(
                h('div', 'flex flex-col gap-4', {}, [
                    h('div', 'text-xl font-semibold', {}, 'An error occurred'),
                    h('div', 'text-red-500', {}, errorData)
                ]),
                devicePageMount.current
            );
            return;
        }
        cleanupFn = DevicePage(devicePageMount.current, deviceData);
    }
    updateDevice();

    const urlParams = new URLSearchParams(window.location.search);
    const deviceId = Number.parseInt(urlParams.get('id') ?? '', 10);
    if (Number.isNaN(deviceId)) {
        deviceData = 'error';
        errorData = 'Invalid device ID';
        updateDevice();
        return;
    }

    const loadDevice = async () => {
        const [success, result] = await apiCall('getDevice', { id: deviceId });
        if (cancelled) return;
        if (!success) {
            deviceData = 'notFound';
            updateDevice();
            return;
        }
        if (result.status === 'error') {
            deviceData = 'error';
            errorData = result.error.message;
            updateDevice();
            return;
        }
        if (!result.data) {
            deviceData = 'notFound';
            updateDevice();
            return;
        }
        deviceData = result.data;
        updateDevice();
    };

    loadDevice();

    return () => {
        cancelled = true;
        if (cleanupFn) {
            cleanupFn();
            cleanupFn = null;
        }
    }
};

const main = async () => {
    const appElement = document.getElementById('app');
    if (!appElement) {
        throw new Error('App element not found');
    }
    RootComponent(appElement);
    
};

main();
