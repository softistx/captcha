import { afterAll, beforeAll } from 'bun:test';
import { RedisClient } from 'bun';

/**
 * A throwaway `redis:7.4` container on a free port: started before the file's
 * specs, stopped after. It touches no other container and no volume
 * (`--rm`, no `-v`).
 */
export function useRedisContainer() {
	const state = {} as { uri: string; client: RedisClient; id: string };
	beforeAll(async () => {
		const port = await freePort();
		const run = Bun.spawnSync([
			'docker',
			'run',
			'--rm',
			'-d',
			'--label',
			'softistx-captcha-spec=1',
			'-p',
			`127.0.0.1:${port}:6379`,
			'redis:7.4',
		]);
		if (run.exitCode !== 0) {
			throw new Error(`docker run redis:7.4 failed: ${run.stderr.toString()}`);
		}
		state.id = run.stdout.toString().trim();
		state.uri = `redis://127.0.0.1:${port}`;
		state.client = new RedisClient(state.uri);
		for (let tries = 0; ; tries++) {
			try {
				await state.client.connect();
				if ((await state.client.send('PING', [])) === 'PONG') break;
			} catch (cause) {
				if (tries > 100) throw cause;
			}
			await Bun.sleep(100);
		}
	}, 120_000);
	afterAll(() => {
		state.client?.close();
		if (state.id) Bun.spawnSync(['docker', 'stop', '-t', '1', state.id]);
	});
	return state;
}

async function freePort(): Promise<number> {
	const server = Bun.listen({
		hostname: '127.0.0.1',
		port: 0,
		socket: { data() {} },
	});
	const { port } = server;
	server.stop(true);
	return port;
}
