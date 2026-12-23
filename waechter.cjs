/* waechter.cjs - eigener kleiner Prozess zwischen Spiel und cloudflared.
 * Windows beendet Kindprozesse nicht mit ihrem Elternprozess. Stirbt das Spiel (auch hart), schließt sich hier stdin und cloudflared wird beendet. */
'use strict';
const { spawn } = require('node:child_process');
const [, , exe, ...args] = process.argv;
const umgebung = { ...process.env }; for (const k in umgebung) if (/^(TUNNEL_|ELECTRON_)/i.test(k)) delete umgebung[k];
const kind = spawn(exe, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, env: umgebung });
const schreib = d => { try { process.stderr.write(d); } catch { /* Spiel ist weg */ } };
process.stderr.on('error', () => {});
kind.stdout.on('data', schreib); kind.stderr.on('data', schreib);
kind.on('error', e => { schreib('WAECHTER ' + e.code + '\n'); process.exit(3); });
kind.on('exit', c => process.exit(c || 0));
const ende = () => { kind.kill(); setTimeout(() => process.exit(0), 2000); };
process.stdin.on('end', ende).on('close', ende).on('error', ende).resume();
