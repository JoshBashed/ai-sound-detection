/**
 * Create device menu component
 * @param {HTMLElement} mountRef The mount reference
 * @param {{ onCreate: (name: string) => void }} props The component props
 * @returns {() => void} The cleanup function
 */
const CreateDeviceMenu = (mountRef, props) => {
    const nameInputRef = createRef();
    const submitButtonRef = createRef();
    const statusMessageRef = createRef();

    render(
        h('div', 'flex flex-col gap-4', {}, [
            h('h2', 'text-lg font-semibold', {}, 'Create New Device'),
            h('input', 'font-sans w-full px-3 py-2 bg-zinc-800 border border-zinc-700 rounded-md text-zinc-50 focus:outline-none focus:ring-2 focus:ring-zinc-500 focus:border-transparent focus:ring-offset-2 ring-offset-zinc-950 transition-all', { type: 'text', placeholder: 'Device Name (max 20 characters)', maxlength: '20' }, [], nameInputRef),
            h('span', 'text-sm text-zinc-400 hidden', {}, '', statusMessageRef),
            h('div', 'flex justify-end', {}, [
                h('button', 'px-4 py-2 bg-zinc-700 cursor-pointer text-zinc-50 rounded-md hover:bg-zinc-600 focus:outline-none focus:ring-2 focus:ring-zinc-500 focus:ring-offset-2 ring-offset-zinc-950 transition-all disabled:opacity-50 disabled:cursor-not-allowed', { type: 'button', disabled: 'true' }, 'Create', submitButtonRef),
            ]),
        ]),
        mountRef
    );

    /**
     * Update status message
     * @param {string} message 
     * @param {'error' | 'success' | 'loading' | ''} type
     */
    const updateStatus = (message, type) => {
        statusMessageRef.current.textContent = message;
        if (message) {
            statusMessageRef.current.classList.remove('hidden');
            statusMessageRef.current.classList.toggle('text-red-500', type === 'error');
            statusMessageRef.current.classList.toggle('text-green-500', type === 'success');
            statusMessageRef.current.classList.toggle('text-zinc-400', type === 'loading' || type === '');
        } else {
            statusMessageRef.current.classList.add('hidden');
        }
    }

    /**
     * Handle input change to enable/disable submit button
     */
    const inputHandler = () => {
        const value = nameInputRef.current.value.trim();
        if (value.length > 0 && value.length <= 20) {
            submitButtonRef.current.disabled = false;
        } else {
            submitButtonRef.current.disabled = true;
        }
        updateStatus('', '');
    };
    nameInputRef.current.addEventListener('input', inputHandler);

    /**
     * Submit
     * @returns {Promise<void>}
     */
    const submit = async () => {
        const name = nameInputRef.current.value.trim();
        if (name.length === 0 || name.length > 20) {
            updateStatus('Device name must be between 1 and 20 characters', 'error');
            return;
        }
        submitButtonRef.current.disabled = true;
        updateStatus('Creating device...', 'loading');
        const [success, dataOrError] = await apiCall('createDevice', { name });

        if (!success) {
            updateStatus(dataOrError.message, 'error');
            submitButtonRef.current.disabled = false;
            return;
        }

        if (dataOrError.status !== 'ok') {
            updateStatus(dataOrError.error.message, 'error');
            submitButtonRef.current.disabled = false;
            return;
        }

        updateStatus('Device created successfully. Key: ' + dataOrError.data.id + ':' + dataOrError.data.key, 'success');
        nameInputRef.current.value = '';
        submitButtonRef.current.disabled = false;
        props.onCreate(dataOrError.data.name);
    };
    submitButtonRef.current.addEventListener('click', submit);
    
    // Cleanup function to remove event listeners
    return () => {
        nameInputRef.current.removeEventListener('input', inputHandler);
        submitButtonRef.current.removeEventListener('click', submit);
    };
};

/**
 * Create device button component
 * @param {HTMLElement} mountRef The mount reference
 * @param {{ onCreate: (name: string) => void }} props The component props
 * @returns {() => void} The cleanup function
 */
const CreateDeviceButton = (mountRef, props) => {
    const buttonRef = createRef();
    const dropdownRef = createRef();
    let isOpen = false;
    /** @type {number | undefined} */
    let hideTimeout = undefined;

    render(
        h('div', 'relative', {}, [
            h(
                'button',
                'px-4 py-2 bg-zinc-700 cursor-pointer text-zinc-50 rounded-md hover:bg-zinc-600 focus:outline-none focus:ring-2 focus:ring-zinc-500 focus:ring-offset-2 ring-offset-zinc-950 transition-all',
                { type: 'button' },
                'Create Device',
                buttonRef
            ),
            h(
                'div',
                'absolute right-0 pt-4',
                {},
                [
                    h('div', 'bg-zinc-900 border-1 border-zinc-700 rounded-lg shadow-lg overflow-hidden hidden transition-all duration-200 ease-out origin-top-right w-lg p-4', {}, [
                    ], dropdownRef),
                ],
            )
        ]),
        mountRef
    );

    /**
     * Toggle dropdown visibility with delay on mouse events
     * @param {boolean} show 
     */
    const toggleDropdown = (show) => {
        // Clear any existing timeout
        if (hideTimeout) clearTimeout(hideTimeout);
        if (show) {
            dropdownRef.current.classList.add('opacity-0', 'pointer-events-none', '-translate-y-4', 'scale-95');
            dropdownRef.current.classList.remove('hidden');
            requestAnimationFrame(() => {
                dropdownRef.current.classList.remove('opacity-0', 'pointer-events-none', '-translate-y-4', 'scale-95');
            });
        } else {
            dropdownRef.current.classList.add('opacity-0', 'pointer-events-none', '-translate-y-4', 'scale-95');
            hideTimeout = setTimeout(() => {
                dropdownRef.current.classList.add('hidden');
                dropdownRef.current.classList.remove('opacity-0', 'pointer-events-none', '-translate-y-4');
            }, 200);
        }
    };

    /**
     * Handle document click to manage dropdown visibility
     * @param {MouseEvent} e 
     */
    const clickHandler = (e) => {
        if (buttonRef.current.contains(e.target)) {
            isOpen = !isOpen;
            toggleDropdown(isOpen);
        } else if (!dropdownRef.current.contains(e.target)) {
            isOpen = false;
            toggleDropdown(isOpen);
        }
    }
    document.addEventListener('click', clickHandler);

    const menuCleanup = CreateDeviceMenu(dropdownRef.current, {
        onCreate: props.onCreate
    });

    // Cleanup function to remove event listener
    return () => {
        document.removeEventListener('click', clickHandler);
        menuCleanup();
    };
};

/**
 * Device item component
 * @param {HTMLElement} mountRef
 * @param {{ id: number; name: string }} device
 * @return {() => void} The cleanup function
 */
const DeviceItem = (mountRef, device) => {
    render(
        h('a', 'p-4 bg-zinc-900 border-1 border-zinc-700 rounded-md flex flex-row items-center justify-between gap-2', {
            href: '/device?id=' + encodeURIComponent(device.id)
        }, [
            h('span', 'text-lg font-semibold', {}, device.name),
            h('span', 'font-mono text-sm text-zinc-400', {}, 'ID: ' + device.id),
        ]),
        mountRef
    );

    return () => {};
};

/**
 * Devices list component
 * @param {HTMLElement} mountRef The mount reference
 * @param {{ updateFn: { current: null | () => void } }}
 * @returns {() => void} The cleanup function
 */
const DevicesList = (mountRef, { updateFn }) => {
    const listRef = createRef();
    render(
        h('div', 'flex w-full flex-col gap-4', {}, [
        ], listRef),
        mountRef
    );
    /** @type {Array<() => void>} */
    let devices = [];
    let cancelled = false;

    /**
     * Load devices from API and render
     * @returns {Promise<void>}
     */
    const loadDevices = async () => {
        devices.forEach((cleanup) => cleanup());
        devices = [];
        removeAllChildren(listRef.current);
        const [success, dataOrError] = await apiCall('listDevices', {});
        if (cancelled) return;

        if (!success) {
            render(
                h('span', 'text-red-500', {}, 'Error: ' + dataOrError),
                listRef.current
            );
            return;
        }
        if (dataOrError.status !== 'ok') {
            render(
                h('span', 'text-red-500', {}, 'Error: ' + dataOrError.error.message),
                listRef.current
            );
            return;
        }
        if (dataOrError.data.length === 0) {
            render(
                h('span', 'text-zinc-400', {}, 'No devices found. Create one using the button above.'),
                listRef.current
            );
            return;
        }

        dataOrError.data.forEach((device) => {
            const item = document.createElement('div');
            item.classList.add('w-full', 'flex');
            render(
                h('div', 'w-full', {}, []),
                item
            );
            const cleanup = DeviceItem(item.firstChild, device);
            devices.push(cleanup);
            listRef.current.appendChild(item);
        });
    };
    
    loadDevices();
    updateFn.current = loadDevices;

    // Cleanup function to cancel loading and remove devices
    return () => {
        cancelled = true;
        devices.forEach((cleanup) => cleanup());
        devices = [];
    };
};

/**
 * Main application entry point
 * @param {HTMLElement} appElement The root application element
 * @returns {void}
 */
const RootComponent = (appElement) => {
    const createDeviceMount = createRef();
    const devicesListMount = createRef();
    const updateFn = createDataRef(null);

    render(
        h('div', 'w-full max-w-4xl p-8 flex flex-col gap-8', {}, [
            h('div', 'flex justify-between gap-4', {}, [
                h('h1', 'text-3xl font-bold', {}, 'Device Manager'),
                h('div', 'flex', {}, [], createDeviceMount)
            ]),
            h('div', 'flex', {}, [], devicesListMount),
        ]),
        appElement
    );
    CreateDeviceButton(createDeviceMount.current, {
        onCreate: (name) => {
            if (updateFn.current) {
                updateFn.current();
            }
        }
    });
    DevicesList(devicesListMount.current, { updateFn });
};

const main = async () => {
    const appElement = document.getElementById('app');
    if (!appElement) {
        throw new Error('App element not found');
    }
    RootComponent(appElement);
    
};

main();
