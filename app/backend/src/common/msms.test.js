import assert from 'node:assert';
process.env.NODE_ENV = 'test';
const { nameFrom, resolveRole, districtsFrom, decodeToken, districtsOfHm, profileFrom, udiseOf, findSchool, schoolOf } = await import('./msms.js');

assert.equal(resolveRole({ userRole: 'PMU', districtId: null }), null);
assert.equal(resolveRole({ userRole: 'PMU', staffType: 'PMU', districtId: 4 }), null);
assert.equal(resolveRole({ userRole: 'RC', districtId: 4 }), 'REGION');
assert.equal(resolveRole({ userRole: 'rc' }), 'REGION');
assert.equal(resolveRole({ userRole: 'State co-ordinator' }), 'STATE');
assert.equal(resolveRole({ userRole: 'State-leads' }), 'STATE');
assert.equal(resolveRole({ userRole: 'HM', districtId: 12 }), 'DISTRICT');
assert.equal(resolveRole({ userRole: 'HM', districtId: null }), 'DISTRICT');
assert.equal(resolveRole({ userRole: 'DMS', districtId: 12 }), null);
assert.equal(resolveRole({ userRole: 'XYZ' }), null);
assert.equal(resolveRole({ userRole: 'PMU', designation: 'State Lead - Enrollment' }), 'SUPER_ADMIN');
assert.equal(resolveRole({ userRole: 'RC', designation: 'state lead - enrollment', districtId: 3 }), 'SUPER_ADMIN');
assert.equal(resolveRole({ userRole: 'PMU', designation: 'Program Associate' }), null);
await assert.rejects(profileFrom({ userRole: 'XYZ' }), error => error.message === 'Invalid Credentials' && error.status === 403);

assert.deepEqual(districtsFrom({ data: [{ districtId: 5, districtName: 'Salem ' }, { districtId: 5, districtName: 'Salem' }, { districtId: 6, districtName: 'Erode' }] }),
  [{ id: '5', name: 'SALEM' }, { id: '6', name: 'ERODE' }]);
assert.deepEqual(districtsFrom([{ id: 7, name: 'Namakkal' }]), [{ id: '7', name: 'NAMAKKAL' }]);
assert.deepEqual(districtsFrom({ message: 'ok', result: { schools: [{ schoolName: 'A', district_id: 9, district: 'Karur' }] } }), [{ id: '9', name: 'KARUR' }]);
assert.deepEqual(districtsFrom(null), []);

const sample = [
  { districtName: 'KANCHEEPURAM', districtId: 1, schoolName: 'A', regionCode: '0002', hmPhone: 9443001679 },
  { districtName: 'CHENGALPATTU', districtId: 33, schoolName: 'B', regionCode: '0002', hmPhone: 9444763741 },
  { districtName: 'CHENNAI (EXT. GCC)', districtId: 29, schoolName: 'C', regionCode: '0002', hmPhone: 9941494887 },
  { districtName: 'CHENGALPATTU', districtId: 33, schoolName: 'D', regionCode: '0002', hmPhone: 9884706404 },
  { districtName: 'TIRUVALLUR', districtId: 2, schoolName: 'E', regionCode: '0002', hmPhone: 9486715695 },
];
assert.deepEqual(districtsFrom(sample).map(d => d.name), ['KANCHEEPURAM', 'CHENGALPATTU', 'CHENNAI (EXT. GCC)', 'TIRUVALLUR']);
assert.deepEqual(districtsOfHm(sample, '9884706404'), [{ id: '33', name: 'CHENGALPATTU' }]);
assert.deepEqual(districtsOfHm(sample, '9000000000'), []);
const body = Buffer.from(JSON.stringify({ userData: { userName: '8682872464', userRole: 'PMU', regionCode: '0001' } })).toString('base64url');
assert.equal(decodeToken(`x.${body}.y`).userRole, 'PMU');
assert.equal(decodeToken('garbage'), null);
assert.equal(nameFrom({ userName: '1', loginReply: { name: '  Priya   Raman ' } }), 'Priya Raman');
assert.equal(nameFrom({ userName: '1', loginReply: { data: { fullName: 'A B' } } }), 'A B');
assert.equal(nameFrom({ userName: '1', staffName: 'From Token' }), 'From Token');
assert.equal(nameFrom({ userName: '1', loginReply: {} }), null);
assert.deepEqual(await profileFrom({ userName: '9', userRole: 'State coordinator', loginReply: { name: 'Asha K' } }), { username: '9', name: 'Asha K', role: 'STATE', region: null, district: null });

const schools = [
  { districtName: 'CHENGALPATTU', districtId: 33, udiseCode: 33030705144, schoolName: 'Chengalpattu DMS', regionCode: '0002', regionName: 'Palaru', hmName: 'Murali', hmPhone: 9444763741, rcName: 'Mr. Mani', rcPhone: 9994698299, raName: 'Madhan R', raPhone: 9597918355, raCode: '00109' },
  { districtName: 'CHENGALPATTU', districtId: 33, udiseCode: 33030700602, schoolName: 'Police Public School', regionCode: '0002', regionName: 'Palaru', hmName: 'Juliet', hmPhone: 9884706404 },
  { districtName: 'TIRUVALLUR', districtId: 2, udiseCode: 33010100702, schoolName: 'Tiruvallur DMS', regionCode: '0002', regionName: 'Palaru', hmName: 'Lalitha', hmPhone: 9486715695 },
  { districtName: 'SALEM', districtId: 7, udiseCode: 33080302205, schoolName: 'Salem DMS', regionCode: '0005', regionName: 'Yercaud', hmName: 'Mathivanan', hmPhone: 9894912155 },
];
assert.equal(udiseOf({ udiseCode: 33030705144 }), '33030705144');
assert.equal(udiseOf({ userName: '1', loginReply: { data: { udise_code: ' 33030705144 ' } } }), '33030705144');
assert.equal(udiseOf({ userName: '1' }), null);
assert.equal(findSchool(schools, { udise: 33030700602 }).schoolName, 'Police Public School');
assert.equal(findSchool(schools, { udise: '33030705144', districtId: 2 }).schoolName, 'Chengalpattu DMS');
assert.equal(findSchool(schools, { phone: '9884706404', districtId: 33 }).hmName, 'Juliet');
assert.equal(findSchool(schools, { districtId: 2 }).schoolName, 'Tiruvallur DMS');
assert.equal(findSchool(schools, { districtId: 33 }), null);
assert.equal(findSchool(schools, {}), null);
assert.equal(schoolOf(schools[0]).rcPhone, '9994698299'); assert.equal(schoolOf(schools[0]).udiseCode, '33030705144');

const urls = [];
globalThis.fetch = async url => {
  urls.push(String(url));
  const m = /regionCode=(\d+)/.exec(String(url));
  const rows = m ? schools.filter(s => s.regionCode === m[1]) : schools;
  return new Response(JSON.stringify(rows), { status: 200, headers: { 'Content-Type': 'application/json' } });
};
const hm = (extra = {}) => ({ userName: '9000000001', userRole: 'HM', regionCode: '0002', ...extra });
let p = await profileFrom(hm({ districtId: 33, udiseCode: 33030700602 }));
assert.equal(p.district, 'CHENGALPATTU'); assert.equal(p.districtId, '33'); assert.equal(p.udiseCode, '33030700602');
p = await profileFrom(hm({ udiseCode: 33010100702 }));
assert.equal(p.district, 'TIRUVALLUR'); assert.equal(p.districtId, '2'); assert.equal(p.udiseCode, '33010100702');
p = await profileFrom(hm({ udiseCode: 33080302205 }));
assert.equal(p.district, 'SALEM'); assert.equal(p.districtId, '7'); assert.ok(urls.some(u => !u.includes('regionCode=')));
p = await profileFrom({ userName: '9000000002', userRole: 'HM', udiseCode: 33030705144 });
assert.equal(p.district, 'CHENGALPATTU'); assert.equal(p.udiseCode, '33030705144');
p = await profileFrom({ userName: '9884706404', userRole: 'HM', regionCode: '0002' });
assert.equal(p.district, 'CHENGALPATTU'); assert.equal(p.udiseCode, '33030700602');
p = await profileFrom(hm({ districtName: ' salem ', udiseCode: 33010100702 }));
assert.equal(p.district, 'SALEM'); assert.equal(p.districtId, '7');
p = await profileFrom(hm({ loginReply: { data: { districtId: 2 } } }));
assert.equal(p.district, 'TIRUVALLUR'); assert.equal(p.districtId, '2');
p = await profileFrom(hm({ districtId: 7 }));
assert.equal(p.district, 'SALEM'); assert.equal(p.districtId, '7'); assert.equal(p.udiseCode, '33080302205');
p = await profileFrom(hm({ districtId: 999, udiseCode: 33030705144 }));
assert.equal(p.district, 'CHENGALPATTU'); assert.equal(p.districtId, '33');
await assert.rejects(profileFrom(hm({ udiseCode: 99999999999 })), e => e.status === 403);
await assert.rejects(profileFrom({ userName: '1', userRole: 'HM', regionCode: '0002' }), e => e.status === 403);

console.log('MSMS role and region parsing OK');
