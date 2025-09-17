'use strict';

/**
 * Make an API call
 * @template {T}
 * @template {R}
 * @param {string} endpoint The API endpoint path
 * @param {T} body The request body
 * @returns {Promise<[true, { status: 'ok'; data: R } | { status: 'error'; error: { message: string } }] | [false, string]>} The response data or error message
 */
const apiCall = async (endpoint, body) => {
    /** @type {Response} */
    let response;
    try {
        response = await fetch('/api/' + encodeURIComponent(endpoint), {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(body),
        });
    } catch (e) {
        return [false, String(e)];
    }
    if (!response.ok) {
        return [false, `HTTP error: ${response.status}`];
    }
    let responseData;
    try {
        responseData = await response.json();
    } catch (e) {
        return [false, 'Invalid JSON response'];
    }
    return [true, responseData];
}

window.apiCall = apiCall;
