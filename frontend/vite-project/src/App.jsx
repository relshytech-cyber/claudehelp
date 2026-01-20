// frontend/vite-project/src/App.jsx
import { AuthProvider } from './contexts/AuthContext';
import ReleaseTrackerWithAuth from './components/ReleaseTrackerWithAuth';

function App() {
  return (
    <AuthProvider>
      <ReleaseTrackerWithAuth />
    </AuthProvider>
  );
}

export default App;