/**
 * @typedef {import('../types').App} App
 * @typedef {import('../types').Cluster} Cluster
 * @typedef {import('../types').ConnectionInfo} ConnectionInfo
 * @typedef {import('../types').ConnectionParams} ConnectionParams
 */

const clusterHelper = require('./clusterHelper');
const { AUTH_TYPE, COUCHBASE_HOST_PREFIX, COUCHBASE_DEFAULT_KV_CONNECTION_PORT, HOSTING } = require('../constants');
const { escapeV6IpForURL } = require('./escapeV6IPForURL');

let cluster = null;

/**
 * @param {{ connectionInfo: ConnectionInfo }} param0
 * @returns {boolean}
 */
const isCloudStorage = ({ connectionInfo }) => {
	return connectionInfo.host.startsWith(COUCHBASE_HOST_PREFIX.cloud);
};

/**
 * @param {{ connectionInfo: ConnectionInfo }} param0
 * @returns {string}
 */
const generateUrl = ({ connectionInfo }) => {
	if (isCloudStorage({ connectionInfo })) {
		return connectionInfo.host;
	}

	const keyValuePort = connectionInfo.kv_port || COUCHBASE_DEFAULT_KV_CONNECTION_PORT;
	const url = `${COUCHBASE_HOST_PREFIX.selfHosted}${escapeV6IpForURL({ host: connectionInfo.host })}:${keyValuePort}`;

	// The SDK looks up a DNS SRV record first and fails if DNS takes over 500 ms. A host name without a dot has no such record.
	return connectionInfo.host.includes('.') ? url : `${url}?enable_dns_srv=false`;
};

/**
 * @param {{ connectionInfo: ConnectionInfo }}
 * @returns {ConnectionParams}
 */
const generateConnectionParams = ({ connectionInfo }) => {
	if (connectionInfo.authType === AUTH_TYPE.securityCertificate) {
		return {
			url: generateUrl({ connectionInfo }),
			options: {
				authenticator: {
					certificatePath: connectionInfo.security_certificate,
					keyPath: connectionInfo.security_certificate_key,
				},
			},
		};
	}

	return {
		url: generateUrl({ connectionInfo }),
		options: {
			username: connectionInfo.couchbase_username,
			password: connectionInfo.couchbase_password,
		},
	};
};

/**
 * @param {{ connectionInfo: ConnectionInfo, app: App }} param0
 * @throws {Error}
 * @returns {Promise<Cluster>}
 */
const connect = async ({ connectionInfo, app }) => {
	if (cluster) {
		return cluster;
	}
	const couchbase = await app.require('couchbase');
	const { url, options } = generateConnectionParams({ connectionInfo });
	cluster = await couchbase.connect(url, options);
	const buckets = await clusterHelper.getAllBuckets({ cluster });
	const selectedBucket = connectionInfo.couchbase_bucket;

	if (selectedBucket && !buckets?.map(bucket => bucket.name).includes(selectedBucket)) {
		throw new Error(`Bucket ${selectedBucket} doesn't exist`);
	}

	return cluster;
};

/**
 * @returns {Promise<void>}
 */
const disconnect = async () => {
	await cluster?.close();
	cluster = null;
};

const getConnectionInfo = () => {
	const host = cluster?._connStr || '';
	const isCloud = isCloudStorage({ connectionInfo: { host } });
	const hosting = isCloud ? HOSTING.capella : HOSTING.selfHosted;

	return {
		hosting,
	};
};

module.exports = {
	connect,
	disconnect,
	getConnectionInfo,
};
