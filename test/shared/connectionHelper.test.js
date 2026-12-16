const { describe, test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const connectionHelper = require('../../shared/helpers/connectionHelper');

const getConnectionUrl = async connectionInfo => {
	let connectionUrl;
	const couchbase = {
		connect: async url => {
			connectionUrl = url;
			return { buckets: () => ({ getAllBuckets: async () => [] }), close: async () => {} };
		},
	};

	await connectionHelper.connect({ connectionInfo, app: { require: () => couchbase } });

	return connectionUrl;
};

afterEach(() => connectionHelper.disconnect());

describe('connect', () => {
	test('skips the DNS SRV lookup for a host name without a dot', async () => {
		assert.equal(
			await getConnectionUrl({ host: 'couchbase-server' }),
			'couchbase://couchbase-server:11210?enable_dns_srv=false',
		);
	});

	test('keeps the DNS SRV lookup for a full domain name', async () => {
		assert.equal(
			await getConnectionUrl({ host: 'couchbase.example.com', kv_port: '11999' }),
			'couchbase://couchbase.example.com:11999',
		);
	});

	test('keeps the cloud connection string unchanged', async () => {
		assert.equal(
			await getConnectionUrl({ host: 'couchbases://cb.example.cloud.couchbase.com' }),
			'couchbases://cb.example.cloud.couchbase.com',
		);
	});
});
