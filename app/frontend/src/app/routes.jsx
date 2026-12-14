import Dashboard from '../features/dashboard/Dashboard.jsx';
import StudentDetails from '../features/students/StudentDetails.jsx';
import Vacancies from '../features/vacancies/Vacancies.jsx';
import DocumentVerification from '../features/documents/DocumentVerification.jsx';
import TcRequests from '../features/tc/TcRequests.jsx';
import Logs from '../features/logs/Logs.jsx';
import Users from '../features/users/Users.jsx';
import MenuFreeze from '../features/users/MenuFreeze.jsx';
import Reports from '../features/reports/Reports.jsx';

const everyone = () => true, admin = u => u.role === 'SUPER_ADMIN';

export const ROUTES = [
  { key: 'dash', label: 'Dashboard', icon: 'grid', section: 'Workspace', can: everyone, render: (user, go) => <Dashboard user={user} go={go} /> },
  { key: 'students', label: 'Student Details', icon: 'users', section: 'Workspace', can: everyone, render: user => <StudentDetails user={user} /> },
  { key: 'seats', label: 'Vacancy Management', icon: 'seat', section: 'Admission process', can: u => u.role !== 'DISTRICT', render: user => <Vacancies user={user} /> },
  { key: 'docs', label: 'Document Verification', icon: 'doc', section: 'Admission process', can: u => admin(u) || u.role === 'DISTRICT', render: user => <DocumentVerification user={user} /> },
  { key: 'tc', label: 'TC Requests', icon: 'list', section: 'Admission process', can: everyone, render: user => <TcRequests user={user} /> },
  { key: 'reports', label: 'Reports', icon: 'list', section: 'Administration', can: admin, render: user => <Reports user={user} /> },
  { key: 'logs', label: 'Change History', icon: 'log', section: 'Administration', can: admin, render: () => <Logs /> },
  { key: 'users', label: 'Users & Access', icon: 'lock', section: 'Administration', can: admin, render: user => <Users me={user} /> },
  { key: 'menus', label: 'Menu Freeze', icon: 'key', section: 'Administration', can: admin, render: () => <MenuFreeze /> },
];

export const visibleRoutes = (user, frozen = []) => ROUTES.filter(r => r.can(user) && (admin(user) || !frozen.includes(r.key)));
