import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import Modal from '../components/Modal';
import EvidenceUpload from '../components/EvidenceUpload';
import { AlertCircle } from 'lucide-react';

const CreateCharging = () => {
    const navigate = useNavigate();
    const [vehicles, setVehicles] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    
    const getLocalTimeStrs = () => {
        const now = new Date();
        const offsetMs = now.getTimezoneOffset() * 60000;
        const local = new Date(now.getTime() - offsetMs);
        return {
            date: local.toISOString().split('T')[0],
            datetime: local.toISOString().slice(0, 16)
        };
    };
    const localDefaults = getLocalTimeStrs();

    const [formData, setFormData] = useState({
        vehicleId: '',
        tanggal: localDefaults.date,
        waktu_mulai: localDefaults.datetime,
        soc_before: '',
        odometer: '',
        dashboard_consumption: ''
    });

    const [evidenceFile, setEvidenceFile] = useState(null);

    useEffect(() => {
        const fetchVehicles = async () => {
            try {
                const res = await axios.get('/evcms/api/vehicles');
                setVehicles(res.data.data.filter(v => v.isActive));
            } catch (err) {
                console.error('Failed to fetch vehicles:', err);
            }
        };
        fetchVehicles();
    }, []);

    const handleChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');

        if (!evidenceFile) {
            setError('Foto evidence dashboard sebelum charging wajib diambil atau diunggah');
            return;
        }

        setLoading(true);
        let cycleId = null;

        try {
            // 1. Create Charging Cycle Draft
            const payload = {
                ...formData,
                tanggal: new Date(formData.tanggal).toISOString(),
                waktu_mulai: new Date(formData.waktu_mulai).toISOString()
            };
            const res = await axios.post('/evcms/api/charging', payload);
            cycleId = res.data.data.id;

            // 2. Upload Evidence Foto
            const fd = new FormData();
            fd.append('type', 'SOC_BEFORE');
            fd.append('evidence', evidenceFile);
            await axios.post(`/evcms/api/charging/${cycleId}/evidence`, fd, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });

            // 3. Start Charging
            await axios.post(`/evcms/api/charging/${cycleId}/start`);

            navigate('/charging');
        } catch (err) {
            // Clean up draft cycle if subsequent steps fail
            if (cycleId) {
                try {
                    await axios.delete(`/evcms/api/charging/${cycleId}`);
                } catch (delErr) {
                    console.error('Failed to cleanup draft cycle:', delErr);
                }
            }
            const msg = err.response?.data?.message 
                || (err.response?.status === 413 ? 'Ukuran file foto terlalu besar. Silakan coba kembali.' : null)
                || err.message 
                || 'Gagal menyimpan data';
            setError(msg);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div style={{ maxWidth: '600px', margin: '0 auto' }}>
            <div className="page-header mb-8">
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '0.5rem' }}>
                    <button 
                        onClick={() => navigate(-1)} 
                        type="button"
                        className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors p-2 rounded-full hover:bg-[var(--border-color)] shrink-0"
                        title="Kembali"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>
                    </button>
                    <h1 className="page-title !mb-0">Mulai Charging Baru</h1>
                </div>
                <div className="ml-14">
                    <p className="page-desc m-0">Masukkan data dari dashboard kendaraan</p>
                </div>
            </div>

            <Modal isOpen={!!error} onClose={() => setError('')} title="Pemberitahuan">
                <div className="flex flex-col items-center justify-center text-center py-4">
                    <div className="w-16 h-16 rounded-full bg-rose-500/10 flex items-center justify-center mb-4 text-rose-500">
                        <AlertCircle size={32} />
                    </div>
                    <p className="text-[var(--text-primary)] font-medium text-lg mb-6">{error}</p>
                    <button onClick={() => setError('')} className="btn btn-primary w-full shadow-lg">Tutup</button>
                </div>
            </Modal>

            <form onSubmit={handleSubmit} className="glass-card">
                <div className="form-group">
                    <label>Pilih Kendaraan</label>
                    <select className="form-control" name="vehicleId" value={formData.vehicleId} onChange={handleChange} required>
                        <option value="">-- Pilih Kendaraan --</option>
                        {vehicles.map(v => (
                            <option key={v.id} value={v.id}>{v.kode} - {v.nomor_polisi}</option>
                        ))}
                    </select>
                </div>

                <div className="form-grid-2">
                    <div className="form-group">
                        <label>Tanggal</label>
                        <input className="form-control" type="date" name="tanggal" value={formData.tanggal} onChange={handleChange} required />
                    </div>
                    <div className="form-group">
                        <label>Waktu Mulai</label>
                        <input className="form-control" type="datetime-local" name="waktu_mulai" value={formData.waktu_mulai} onChange={handleChange} required />
                    </div>
                </div>

                <div className="form-group">
                    <label>SOC Sebelum Charging (%)</label>
                    <input className="form-control" type="number" step="0.1" name="soc_before" value={formData.soc_before} onChange={handleChange} placeholder="Contoh: 16" required />
                </div>

                <div className="form-group">
                    <label>Odometer Kendaraan (km)</label>
                    <input className="form-control" type="number" name="odometer" value={formData.odometer} onChange={handleChange} placeholder="Contoh: 2579" required />
                </div>

                <div className="form-group">
                    <label>Konsumsi Dashboard (kWh/100km)</label>
                    <input className="form-control" type="number" step="0.1" name="dashboard_consumption" value={formData.dashboard_consumption} onChange={handleChange} placeholder="Contoh: 12.9" required />
                </div>

                <hr style={{ borderColor: 'var(--border-color)', margin: '1.5rem 0' }} />

                <h3 style={{ marginBottom: '1rem', fontSize: '1.1rem' }}>Evidence Foto</h3>
                
                <EvidenceUpload
                    label="Foto Dashboard Sebelum Charging (SOC & ODO)"
                    description="Anda dapat langsung mengambil foto kamera di HP atau memilih file dari galeri/laptop."
                    required={true}
                    onFileSelect={(file) => setEvidenceFile(file)}
                />

                <div style={{ marginTop: '2rem' }}>
                    <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={loading}>
                        {loading ? 'Menyimpan & Mengunggah...' : 'Mulai Charging'}
                    </button>
                </div>
            </form>
        </div>
    );
};

export default CreateCharging;
