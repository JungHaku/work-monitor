/** Sends data to the webapp with this person's upload key. */
export async function sendToWebapp(path, data) {
  const { WORK_MONITOR_URL: site, WORK_MONITOR_KEY: key } = process.env;
  if (!site || !key) throw new Error('Set WORK_MONITOR_URL and WORK_MONITOR_KEY in .env.collector first.');
  const response = await fetch(new URL(path, site), {
    method: 'PUT',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error(`The webapp refused the upload (${response.status} for ${path}).`);
  return response.json();
}
