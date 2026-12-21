export function init(): { ok: false; message: string } {
  return {
    ok: false,
    message:
      'Live project writes are disabled. Create .devstack-doctor.json manually with {"version":1,"exclude":[]}.',
  };
}
