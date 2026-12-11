import { useEffect, useState, createContext, useContext } from 'react';
import { BrowserRouter, Routes, Route, Link, Navigate, useNavigate, useParams, useLocation } from 'react-router-dom';
import axios from 'axios';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import './App.css';

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5001/api', withCredentials: true });
const AuthContext = createContext(null);
function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [connectionError, setConnectionError] = useState('');
  useEffect(() => {
    api.get('/auth/me')
      .then(r => {
        setUser(r.data.data);
        setConnectionError('');
      })
      .catch(e => {
        setUser(null);
        if (!e.response) setConnectionError('Cannot reach the ParkPulse API. Check the backend and allowed frontend origin.');
      })
      .finally(() => setLoading(false));
  }, []);
  const logout = async () => { await api.post('/auth/logout'); setUser(null); };
  return <AuthContext.Provider value={{ user, setUser, logout, loading, connectionError, setConnectionError }}>{children}</AuthContext.Provider>;
}
const useAuth = () => useContext(AuthContext);

function Protected({ children, admin = false }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="state">Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (admin && user.role !== 'admin') return <Navigate to="/dashboard" replace />;
  return children;
}

function Layout({ children }) {
  const { user, logout, connectionError } = useAuth();
  const [logoutError, setLogoutError] = useState('');
  const handleLogout = async () => {
    setLogoutError('');
    try { await logout(); }
    catch (e) { setLogoutError(e.response?.data?.message || 'Could not log out. Check your connection.'); }
  };
  return <div className="app-shell">
    <nav>
      <Link className="brand" to="/"><span className="brand-mark">P</span>ParkPulse</Link>
      <div className="navlinks">
        <Link to="/locations">Locations</Link>
        {user ? <>
          <Link to="/dashboard">Dashboard</Link>
          {user.role === 'admin' && <Link to="/admin">Admin</Link>}
          <Link to="/profile">Profile</Link>
          <button type="button" className="button-subtle" onClick={handleLogout}>Log out</button>
        </> : <>
          <Link to="/login">Log in</Link><Link className="primary nav-cta" to="/register">Create account</Link>
        </>}
      </div>
    </nav>
    {(logoutError || connectionError) && <div className="global-alert alert" role="alert">{logoutError || connectionError}</div>}
    <main>{children}</main>
  </div>;
}

function Landing() {
  return <div className="landing-page">
    <section className="hero">
      <div className="hero-copy">
        <p className="eyebrow">PARKING, WITHOUT THE GUESSWORK</p>
        <h1>Find your space. Get on with your day.</h1>
        <p>Discover parking locations, choose an available space, and keep every reservation in one place.</p>
        <div className="actions"><Link className="primary" to="/locations">Browse locations</Link><Link className="secondary-link" to="/register">Create a free account</Link></div>
      </div>
      <aside className="hero-card">
        <span className="hero-card-label">PARKPULSE</span>
        <div className="parking-illustration" aria-hidden="true"><span>P</span></div>
        <h2>Make room for what matters.</h2>
        <p>Simple reservations for your next stop.</p>
      </aside>
    </section>
    <section className="feature-strip" aria-label="ParkPulse features">
      <article><span className="feature-number">01</span><h2>Explore</h2><p>Browse parking locations and hourly rates.</p></article>
      <article><span className="feature-number">02</span><h2>Reserve</h2><p>Choose an open space with your saved vehicle.</p></article>
      <article><span className="feature-number">03</span><h2>Manage</h2><p>Review and cancel reservations from your dashboard.</p></article>
    </section>
  </div>;
}

const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });
const registerSchema = z.object({ name: z.string().min(2), email: z.string().email(), password: z.string().min(10).regex(/[A-Z]/).regex(/[a-z]/).regex(/[0-9]/).regex(/[^A-Za-z0-9]/) });
function AuthPage({ mode }) {
  const { setUser, setConnectionError } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(mode === 'login' ? loginSchema : registerSchema) });
  const submit = async values => {
    setError('');
    try { const r = await api.post(`/auth/${mode}`, values); setUser(r.data.data); setConnectionError(''); navigate('/dashboard'); }
    catch (e) {
      if (e.response) setConnectionError('');
      setError(e.response?.data?.message || 'Cannot reach the ParkPulse API. Check the backend and allowed frontend origin.');
    }
  };
  return <div className="card narrow"><h1>{mode === 'login' ? 'Welcome back' : 'Create account'}</h1>{error && <div className="alert">{error}</div>}
    <form onSubmit={handleSubmit(submit)}>
      {mode === 'register' && <label>Name<input {...register('name')} />{errors.name && <small>{errors.name.message}</small>}</label>}
      <label>Email<input type="email" {...register('email')} />{errors.email && <small>{errors.email.message}</small>}</label>
      <label>Password<input type="password" {...register('password')} />{errors.password && <small>Use 10+ characters with upper, lower, number and symbol</small>}</label>
      <button className="primary" disabled={isSubmitting}>{isSubmitting ? 'Please wait...' : mode === 'login' ? 'Login' : 'Register'}</button>
    </form></div>;
}

function Locations() {
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    api.get('/locations')
      .then(r => setLocations(r.data.data))
      .catch(e => setError(e.response?.data?.message || 'Could not connect to the ParkPulse API'))
      .finally(() => setLoading(false));
  }, []);
  if (loading) return <div className="state">Loading locations...</div>;
  if (error) return <div className="state"><div className="alert">{error}<br />Confirm that the backend is running on port 5001.</div></div>;
  if (!locations.length) return <div className="state">No parking locations yet.</div>;
  return <><h1>Parking locations</h1><div className="grid">{locations.map(l => <article className="card" key={l._id}>
    {l.imageUrl ? <img src={l.imageUrl} alt="" /> : <div className="placeholder">ParkPulse</div>}<h2>{l.name}</h2><p>{l.address}, {l.city}</p><p><b>₹{l.hourlyRate}/hour</b></p><Link className="primary" to={`/locations/${l._id}`}>View & reserve</Link>
  </article>)}</div></>;
}

function LocationDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [location, setLocation] = useState(null);
  const [slots, setSlots] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [error, setError] = useState('');
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  useEffect(() => {
    Promise.all([api.get(`/locations/${id}`), api.get(`/slots?locationId=${id}`), api.get('/vehicles')])
      .then(([locationResponse, slotsResponse, vehiclesResponse]) => {
        setLocation(locationResponse.data.data);
        setSlots(slotsResponse.data.data);
        setVehicles(vehiclesResponse.data.data);
      })
      .catch(e => setError(e.response?.data?.message || 'Could not load this location. Check your connection and sign-in.'));
  }, [id]);
  const book = async slotId => {
    setError('');
    if (!vehicles.length) return setError('Add a vehicle from the dashboard before booking.');
    const vehicleId = selectedVehicleId || vehicles[0]._id;
    const start = new Date(); const end = new Date(start.getTime() + 2 * 3600000);
    try {
      await api.post('/bookings', { locationId: id, slotId, vehicleId, startTime: start, endTime: end });
      navigate('/dashboard', { state: { bookingConfirmed: true } });
    }
    catch (e) { setError(e.response?.data?.message || 'Booking failed'); }
  };
  if (error && !location) return <div className="state"><div className="alert">{error}</div></div>;
  if (!location) return <div className="state">Loading location...</div>;
  return <div className="page-stack">
    <section className="location-heading">
      <p className="eyebrow">{location.city}</p><h1>{location.name}</h1><p>{location.address}</p>
      <p><b>₹{location.hourlyRate}/hour</b> · Bookings are for the next two hours.</p>
    </section>
    {error && <div className="alert" role="alert">{error}</div>}
    {!vehicles.length ? <section className="card inline-notice"><p>Add a vehicle before booking a space.</p><Link className="primary" to="/dashboard">Go to dashboard</Link></section> :
      <label className="vehicle-choice">Book with
        <select value={selectedVehicleId || vehicles[0]._id} onChange={e => setSelectedVehicleId(e.target.value)}>
          {vehicles.map(vehicle => <option key={vehicle._id} value={vehicle._id}>{vehicle.plateNumber} · {vehicle.vehicleType}</option>)}
        </select>
      </label>}
    <section>
      <h2>Choose an available space</h2>
      {slots.length ? <div className="slots">{slots.map(slot =>
        <button className={`slot-card slot-${slot.status}`} disabled={slot.status !== 'available' || !vehicles.length} onClick={() => book(slot._id)} key={slot._id}>
          <strong>{slot.slotNumber}</strong><small>{slot.status}</small>
        </button>
      )}</div> : <p className="empty-state">No spaces have been added to this location yet.</p>}
    </section>
  </div>;
}

function Dashboard() {
  const [vehicles, setVehicles] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const { register, handleSubmit, reset } = useForm({ defaultValues: { vehicleType: 'car' } });
  const navigation = useLocation();

  const load = async () => {
    try {
      const [vehicleResponse, bookingResponse] = await Promise.all([api.get('/vehicles'), api.get('/bookings')]);
      setVehicles(vehicleResponse.data.data);
      setBookings(bookingResponse.data.data);
    } catch (e) {
      setError(e.response?.data?.message || 'Could not load your dashboard. Check the backend connection.');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const addVehicle = async values => {
    setError('');
    setSaving(true);
    try {
      await api.post('/vehicles', values);
      reset({ vehicleType: 'car', plateNumber: '' });
      await load();
    } catch (e) {
      setError(e.response?.data?.message || 'Could not add vehicle. Check the backend connection.');
    } finally {
      setSaving(false);
    }
  };
  const removeVehicle = async id => {
    setError('');
    try {
      await api.delete(`/vehicles/${id}`);
      await load();
    } catch (e) {
      setError(e.response?.data?.message || 'Could not delete vehicle.');
    }
  };
  const cancel = async id => {
    setError('');
    try {
      await api.patch(`/bookings/${id}/cancel`);
      await load();
    } catch (e) {
      setError(e.response?.data?.message || 'Could not cancel booking.');
    }
  };

  if (loading) return <div className="state">Loading dashboard...</div>;
  return <div className="page-stack">
    <header className="page-heading"><p className="eyebrow">YOUR PARKPULSE</p><h1>My dashboard</h1><p>Manage your vehicles and parking reservations.</p></header>
    {navigation.state?.bookingConfirmed && <div className="success" role="status">Booking confirmed. Your reservation is shown below.</div>}
    {error && <div className="alert" role="alert">{error}</div>}
    <div className="grid two">
      <section className="card">
        <div className="section-heading"><div><p className="eyebrow">GARAGE</p><h2>Vehicles</h2></div></div>
        <form onSubmit={handleSubmit(addVehicle)} className="form-grid">
          <label>Plate number<input autoComplete="off" placeholder="e.g. TN 38 AB 1234" {...register('plateNumber', { required: 'Plate number is required', minLength: { value: 2, message: 'Enter a valid plate number' } })} /></label>
          <label>Vehicle type<select {...register('vehicleType')}><option value="car">Car</option><option value="bike">Bike</option><option value="ev">Electric vehicle</option></select></label>
          <button className="primary" disabled={saving}>{saving ? 'Saving...' : 'Add vehicle'}</button>
        </form>
        <div className="list-stack">
          {vehicles.map(vehicle => <article className="list-row" key={vehicle._id}>
            <div><strong>{vehicle.plateNumber}</strong><span>{vehicle.vehicleType}</span></div>
            <button type="button" className="button-subtle" onClick={() => removeVehicle(vehicle._id)}>Remove</button>
          </article>)}
          {!vehicles.length && <p className="empty-state">No vehicles saved yet. Add one before booking.</p>}
        </div>
      </section>
      <section className="card">
        <div className="section-heading"><div><p className="eyebrow">RESERVATIONS</p><h2>My bookings</h2></div></div>
        <div className="list-stack">
          {bookings.map(booking => <article className="booking" key={booking._id}>
            <div className="booking-topline"><strong>{booking.locationId?.name || 'Parking location'}</strong><span className={`status status-${booking.status}`}>{booking.status}</span></div>
            <p>{booking.slotId?.slotNumber || 'Space'} · {booking.vehicleId?.plateNumber || 'Vehicle'}</p>
            <p>{new Date(booking.startTime).toLocaleString()} – {new Date(booking.endTime).toLocaleTimeString()}</p>
            <div className="booking-bottomline"><strong>₹{booking.totalAmount}</strong>
              {!['cancelled', 'completed'].includes(booking.status) && <button type="button" className="button-subtle" onClick={() => cancel(booking._id)}>Cancel booking</button>}
            </div>
          </article>)}
          {!bookings.length && <p className="empty-state">No bookings yet. Browse locations to reserve a space.</p>}
        </div>
      </section>
    </div>
  </div>;
}

function Admin() {
  const [stats, setStats] = useState(null);
  const [logs, setLogs] = useState([]);
  const [users, setUsers] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [locations, setLocations] = useState([]);
  const [locationForm, setLocationForm] = useState({ name: '', address: '', city: '', totalSlots: 10, hourlyRate: 25 });
  const [slotForm, setSlotForm] = useState({ locationId: '', slotNumber: '', slotType: 'car' });
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const [statsResponse, logResponse, userResponse, bookingResponse, locationResponse] = await Promise.all([
        api.get('/dashboard'), api.get('/logs'), api.get('/users'), api.get('/bookings'), api.get('/admin/locations')
      ]);
      setStats(statsResponse.data.data);
      setLogs(logResponse.data.data);
      setUsers(userResponse.data.data);
      setBookings(bookingResponse.data.data);
      setLocations(locationResponse.data.data);
      setSlotForm(current => {
        const stillActive = locationResponse.data.data.some(location => location._id === current.locationId && location.status === 'active');
        const nextActive = locationResponse.data.data.find(location => location.status === 'active');
        return { ...current, locationId: stillActive ? current.locationId : nextActive?._id || '' };
      });
    } catch (e) {
      setError(e.response?.data?.message || 'Could not load admin data. Check your admin access and backend connection.');
    }
  };
  useEffect(() => { load(); }, []);

  const createLocation = async event => {
    event.preventDefault();
    setError('');
    setMessage('');
    setSaving(true);
    try {
      await api.post('/locations', locationForm);
      setLocationForm({ name: '', address: '', city: '', totalSlots: 10, hourlyRate: 25 });
      setMessage('Location added. Add its parking spaces below.');
      await load();
    } catch (e) {
      setError(e.response?.data?.message || 'Could not create location.');
    } finally {
      setSaving(false);
    }
  };
  const createSlot = async event => {
    event.preventDefault();
    setError('');
    setMessage('');
    setSaving(true);
    try {
      await api.post('/slots', slotForm);
      setSlotForm(current => ({ ...current, slotNumber: '' }));
      setMessage('Parking space added.');
      await load();
    } catch (e) {
      setError(e.response?.data?.message || 'Could not add parking space.');
    } finally {
      setSaving(false);
    }
  };
  const toggleUser = async user => {
    setError('');
    try {
      await api.patch(`/users/${user._id}/status`, { isActive: !user.isActive });
      await load();
    } catch (e) {
      setError(e.response?.data?.message || 'Could not update user status.');
    }
  };
  const toggleLocation = async location => {
    setError('');
    try {
      await api.patch(`/locations/${location._id}/status`, { status: location.status === 'active' ? 'inactive' : 'active' });
      await load();
    } catch (e) {
      setError(e.response?.data?.message || 'Could not update location status.');
    }
  };

  return <div className="page-stack">
    <header className="page-heading"><p className="eyebrow">PARKPULSE CONTROL</p><h1>Admin dashboard</h1><p>Manage locations, spaces, users, and reservations.</p></header>
    {error && <div className="alert" role="alert">{error}</div>}
    {message && <div className="success" role="status">{message}</div>}
    {stats && <div className="stats">{Object.entries(stats).map(([key, value]) => <div className="stat-card" key={key}><strong>{value}</strong><span>{key.replace(/[A-Z]/g, match => ` ${match.toLowerCase()}`)}</span></div>)}</div>}
    <div className="grid two">
      <section className="card">
        <p className="eyebrow">LOCATIONS</p><h2>Add a location</h2>
        <form onSubmit={createLocation} className="form-grid">
          {['name', 'address', 'city'].map(key => <label key={key}>{key[0].toUpperCase() + key.slice(1)}
            <input required minLength={key === 'address' ? 5 : 2} value={locationForm[key]} onChange={event => setLocationForm(current => ({ ...current, [key]: event.target.value }))} />
          </label>)}
          <label>Planned spaces<input type="number" min="0" required value={locationForm.totalSlots} onChange={event => setLocationForm(current => ({ ...current, totalSlots: Number(event.target.value) }))} /></label>
          <label>Hourly rate (₹)<input type="number" min="0" step="0.01" required value={locationForm.hourlyRate} onChange={event => setLocationForm(current => ({ ...current, hourlyRate: Number(event.target.value) }))} /></label>
          <button className="primary" disabled={saving}>{saving ? 'Saving...' : 'Add location'}</button>
        </form>
      </section>
      <section className="card">
        <p className="eyebrow">PARKING SPACES</p><h2>Add a space</h2>
        <form onSubmit={createSlot} className="form-grid">
          <label>Location<select required value={slotForm.locationId} onChange={event => setSlotForm(current => ({ ...current, locationId: event.target.value }))}>
            <option value="" disabled>Select a location</option>
            {locations.filter(location => location.status === 'active').map(location => <option value={location._id} key={location._id}>{location.name} · {location.city}</option>)}
          </select></label>
          <label>Space number<input required maxLength="20" placeholder="e.g. A-01" value={slotForm.slotNumber} onChange={event => setSlotForm(current => ({ ...current, slotNumber: event.target.value }))} /></label>
          <label>Space type<select value={slotForm.slotType} onChange={event => setSlotForm(current => ({ ...current, slotType: event.target.value }))}>
            <option value="car">Car</option><option value="bike">Bike</option><option value="ev">Electric vehicle</option>
          </select></label>
          <button className="primary" disabled={saving || !locations.length}>{saving ? 'Saving...' : 'Add space'}</button>
        </form>
      </section>
    </div>
    <section className="card">
      <p className="eyebrow">LOCATION MANAGEMENT</p><h2>Parking locations</h2>
      <div className="list-stack">{locations.map(location => <article className="list-row" key={location._id}>
        <div><strong>{location.name}</strong><span>{location.city} · ₹{location.hourlyRate}/hour · {location.totalSlots} planned spaces</span></div>
        <div className="row-actions"><span className={`status status-${location.status}`}>{location.status}</span><button type="button" className="button-subtle" onClick={() => toggleLocation(location)}>{location.status === 'active' ? 'Deactivate' : 'Activate'}</button></div>
      </article>)}
      {!locations.length && <p className="empty-state">No locations have been created.</p>}</div>
    </section>
    <div className="grid two">
      <section className="card">
        <p className="eyebrow">ACCOUNTS</p><h2>Registered users</h2>
        <div className="list-stack">{users.map(user => <article className="list-row" key={user._id}>
          <div><strong>{user.name}</strong><span>{user.email} · {user.role}</span></div>
          <button type="button" className="button-subtle" onClick={() => toggleUser(user)}>{user.isActive ? 'Disable' : 'Enable'}</button>
        </article>)}</div>
      </section>
      <section className="card">
        <p className="eyebrow">RESERVATIONS</p><h2>All bookings</h2>
        <div className="list-stack">{bookings.map(booking => <article className="booking" key={booking._id}>
          <div className="booking-topline"><strong>{booking.locationId?.name || 'Location'} · {booking.slotId?.slotNumber || 'Space'}</strong><span className={`status status-${booking.status}`}>{booking.status}</span></div>
          <p>{booking.userId?.name || 'User'} · {booking.vehicleId?.plateNumber || 'Vehicle'}</p>
          <p>{new Date(booking.startTime).toLocaleString()} – {new Date(booking.endTime).toLocaleTimeString()}</p>
          <strong>₹{booking.totalAmount}</strong>
        </article>)}
        {!bookings.length && <p className="empty-state">No bookings recorded yet.</p>}</div>
      </section>
    </div>
    <section className="card">
      <p className="eyebrow">AUDIT TRAIL</p><h2>Activity logs</h2>
      <div className="list-stack">{logs.map(log => <article className="list-row" key={log._id}>
        <div><strong>{log.action}</strong><span>{log.actorId?.email || 'System'} · {new Date(log.createdAt).toLocaleString()}</span></div>
      </article>)}</div>
    </section>
  </div>;
}

function Profile() {
  const { user, setUser } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const save = async event => {
    event.preventDefault();
    setError('');
    setMessage('');
    setSaving(true);
    try {
      const response = await api.patch('/auth/profile', { name, phone });
      setUser(response.data.data);
      setMessage('Profile updated.');
    } catch (e) {
      setError(e.response?.data?.message || 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  };
  return <div className="card narrow page-stack">
    <p className="eyebrow">YOUR ACCOUNT</p><h1>Profile</h1>
    {error && <div className="alert" role="alert">{error}</div>}
    {message && <div className="success" role="status">{message}</div>}
    <form onSubmit={save} className="form-grid">
      <label>Name<input required minLength="2" maxLength="100" value={name} onChange={event => setName(event.target.value)} /></label>
      <label>Email<input value={user?.email || ''} disabled /></label>
      <label>Phone (optional)<input maxLength="20" value={phone} onChange={event => setPhone(event.target.value)} /></label>
      <label>Role<input value={user?.role || ''} disabled /></label>
      <button className="primary" disabled={saving}>{saving ? 'Saving...' : 'Save profile'}</button>
    </form>
  </div>;
}
function NotFound() { return <div className="state"><h1>404</h1><p>Page not found.</p><Link to="/">Go home</Link></div>; }

export default function App() {
  return <AuthProvider><BrowserRouter><Layout><Routes>
    <Route path="/" element={<Landing />} /><Route path="/login" element={<AuthPage mode="login" />} /><Route path="/register" element={<AuthPage mode="register" />} />
    <Route path="/locations" element={<Locations />} /><Route path="/locations/:id" element={<Protected><LocationDetails /></Protected>} />
    <Route path="/dashboard" element={<Protected><Dashboard /></Protected>} /><Route path="/admin" element={<Protected admin><Admin /></Protected>} />
    <Route path="/profile" element={<Protected><Profile /></Protected>} /><Route path="*" element={<NotFound />} />
  </Routes></Layout></BrowserRouter></AuthProvider>;
}
