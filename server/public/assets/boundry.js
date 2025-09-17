'use strict';
/**
 * Boundry is a simple library for creating and rendering elements to the DOM.
 * @module Boundry
 */

/**
 * Special tag names that require a namespace
 */
const SPECIAL_TAGS = {
    svg: 'http://www.w3.org/2000/svg',
    // All SVG tags are in the SVG namespace
    circle: 'http://www.w3.org/2000/svg',
    defs: 'http://www.w3.org/2000/svg',
    ellipse: 'http://www.w3.org/2000/svg',
    g: 'http://www.w3.org/2000/svg',
    path: 'http://www.w3.org/2000/svg'
};

/**
 * A class that represents a non-rendered element.
 * @class
 */
class BoundryElement {
    /**
     * The tag name of the element.
     * @type {(string)}
     * @public
     */
    tagName = '';

    /**
     * A map of attributes to their values.
     * @type {{[key: string]: string}}
     * @public
     */
    attributes = {};

    /**
     * The children of the element.
     * @type {(BoundryElement | string | HTMLElement)[]}
     * @public
     */
    children = [];

    /**
     * A target reference to the element.
     * @type {({current: HTMLElement} | null)}
     */
    ref = null;

    /**
     * Creates a new BoundryElement.
     * @param {string} tagName The tag name of the element.
     * @param {{[key: string]: string}} attributes A map of attributes to their values.
     * @param {(BoundryElement | string | HTMLElement)[]} children The children of the element.
     * @param {({current: HTMLElement} | null)} ref A target reference to the element.
     * @returns {BoundryElement}
     */
    static create(tagName, attributes, children, ref) {
        const element = new BoundryElement();
        element.tagName = tagName;
        element.attributes = attributes;
        element.children = children;
        element.ref = ref;
        return element;
    }
}

/**
 * Renders a tree of elements to the DOM.
 * @param {(BoundryElement | string | HTMLElement)} element The element to render.
 * @param {HTMLElement} parent The parent element to render to.
 * @returns {void}
 */
const render = (element, parent) => {
    /**
     * The queue of elements to render.
     * @type {({element: BoundryElement | string | HTMLElement, parent: HTMLElement})[]}
     */
    const renderQueue = [{ element, parent }];

    // Loop through the render queue.
    while (renderQueue.length > 0) {
        const currentElement = renderQueue.shift();

        // Parrent and current element.
        const parent = currentElement.parent;
        const element = currentElement.element;

        // If the element is a BoundryElement.
        if (element instanceof BoundryElement) {
            // Create the element.
            const newElement = SPECIAL_TAGS[element.tagName]
                ? document.createElementNS(
                      SPECIAL_TAGS[element.tagName],
                      element.tagName
                  )
                : document.createElement(element.tagName);

            // If the element has a ref.
            if (element.ref instanceof Function) {
                element.ref(newElement);
            } else if (element.ref) {
                element.ref.current = newElement;
            }

            // Set the attributes.
            for (const [key, value] of Object.entries(element.attributes)) {
                newElement.setAttribute(key, value);
            }

            // Append the element to the parent.
            parent.appendChild(newElement);

            // Add the children to the render queue.
            if (element.children instanceof Array) {
                for (const child of element.children) {
                    renderQueue.push({ element: child, parent: newElement });
                }
            } else {
                renderQueue.push({
                    element: element.children,
                    parent: newElement
                });
            }
        }

        // If the element is an HTMLElement.
        else if (element instanceof HTMLElement) {
            // Append the element to the parent.
            parent.appendChild(element);
        }

        // If the element is none of the above, we will force it to be a string.
        else {
            // Create a text node.
            const textNode = document.createTextNode(element);

            // Append the text node to the parent.
            parent.appendChild(textNode);
        }
    }
};

/**
 * Create a reference to an element.
 * @returns {{current: HTMLElement}}
 */
const createRef = () => {
    return { current: null };
};

/**
 * Create a reference to data.
 * @template T
 * @param {T} initialValue The initial value of the reference.
 * @returns {{current: T}}
 */
const createDataRef = (initialValue) => {
    return { current: initialValue };
};

/**
 * Creates a new BoundryElement.
 * @param {string} tagName The tag name of the element.
 * @param {string} className The class name of the element.
 * @param {{[key: string]: string}} attributes A map of attributes to their values.
 * @param {(BoundryElement | string | HTMLElement)[]} children The children of the element.
 * @param {{current: HTMLElement} | null} ref A target reference to the element.
 */
const h = (tagName, className, attributes, children, ref = null) => {
    // Create the element.
    const element = BoundryElement.create(
        tagName,
        {
            class: className,
            ...attributes
        },
        children,
        ref
    );

    // Return the element.
    return element;
};

/**
 * Removes all children from an element. (Used in hosting components)
 * @param {HTMLElement} element The element to remove the children from.
 * @returns {void}
 */
const removeAllChildren = (element) => {
    Array.from(element.children).forEach((child) => {
        element.removeChild(child);
    });
};

/**
 * Generates a random UUID.
 * @returns {string}
 */
const uuid = () => {
    if (window.crypto.randomUUID) {
        return window.crypto.randomUUID();
    }

    if (typeof window.crypto !== 'undefined') {
        return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
            const r =
                window.crypto.getRandomValues(new Uint32Array(1))[0] /
                0xffffffff;
            const v = c === 'x' ? r : (r & 0x3) | 0x8;
            return v.toString(16);
        });
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        const v = c === 'x' ? r : (r & 0x3) | 0x8;
        return v.toString(16);
    });
};

window.BoundryElement = BoundryElement;
window.render = render;
window.createRef = createRef;
window.createDataRef = createDataRef;
window.h = h;
window.removeAllChildren = removeAllChildren;
window.uuid = uuid;
