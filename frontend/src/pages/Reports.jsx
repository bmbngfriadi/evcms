import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';

const Reports = () => {
    const [reportData, setReportData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [exporting, setExporting] = useState(false);
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const { hasPermission, token } = useAuth();

    const fetchReport = async (sDate = startDate, eDate = endDate) => {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            if (sDate) params.append('startDate', sDate);
            if (eDate) params.append('endDate', eDate);
            const queryString = params.toString() ? `?${params.toString()}` : '';

            const response = await axios.get(`/evcms/api/reports${queryString}`);
            setReportData(response.data.data);
        } catch (error) {
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchReport('', '');
    }, []);

    const formatCurrency = (value) => {
        return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR' }).format(value);
    };

    const handleFilter = (e) => {
        if (e) e.preventDefault();
        fetchReport(startDate, endDate);
    };

    const handleReset = () => {
        setStartDate('');
        setEndDate('');
        fetchReport('', '');
    };

    const handleExport = async () => {
        setExporting(true);
        try {
            const params = new URLSearchParams();
            if (startDate) params.append('startDate', startDate);
            if (endDate) params.append('endDate', endDate);
            const queryString = params.toString() ? `?${params.toString()}` : '';

            const response = await axios.get(`/evcms/api/reports/export${queryString}`, {
                responseType: 'blob'
            });
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            const filename = (startDate && endDate)
                ? `Laporan_EVCMS_${startDate}_sd_${endDate}.xlsx`
                : (startDate ? `Laporan_EVCMS_dari_${startDate}.xlsx` : `Laporan_EVCMS_${new Date().getTime()}.xlsx`);
            link.setAttribute('download', filename);
            document.body.appendChild(link);
            link.click();
            link.remove();
        } catch (error) {
            console.error('Export failed', error);
            alert('Gagal mengekspor laporan');
        } finally {
            setExporting(false);
        }
    };

    return (
        <div className="animate-fade-up max-w-7xl mx-auto pb-12">
            <div className="page-header mb-6 flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
                <div>
                    <h1 className="page-title">Laporan</h1>
                    <p className="page-desc">Rekapitulasi Konsumsi dan Biaya Charging per Kendaraan</p>
                </div>
                {hasPermission('report.export') && (
                    <button 
                        onClick={handleExport} 
                        disabled={exporting || loading}
                        className="btn btn-primary shadow-lg hover:shadow-xl hover:-translate-y-1 transition-all flex items-center gap-2"
                        title="Export data sesuai filter tanggal ke file Excel dengan rumus otomatis"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><path d="M8 13h2"></path><path d="M8 17h2"></path><path d="M14 13h2"></path><path d="M14 17h2"></path></svg>
                        {exporting ? 'Mengekspor Excel...' : 'Export ke Excel'}
                    </button>
                )}
            </div>

            {/* Filter Rentang Tanggal */}
            <div className="glass-card mb-8 p-6 shadow-sm border border-[var(--border-color)]">
                <form onSubmit={handleFilter} className="flex flex-col lg:flex-row items-stretch lg:items-end gap-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1">
                        <div>
                            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-2">
                                Dari Tanggal
                            </label>
                            <input 
                                type="date" 
                                value={startDate} 
                                onChange={(e) => setStartDate(e.target.value)} 
                                className="form-control"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-2">
                                Sampai Tanggal
                            </label>
                            <input 
                                type="date" 
                                value={endDate} 
                                onChange={(e) => setEndDate(e.target.value)} 
                                className="form-control"
                            />
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <button 
                            type="submit" 
                            disabled={loading}
                            className="btn btn-primary flex-1 sm:flex-initial flex items-center justify-center gap-2 whitespace-nowrap"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"></polygon></svg>
                            Terapkan Filter
                        </button>
                        {(startDate || endDate) && (
                            <button 
                                type="button" 
                                onClick={handleReset} 
                                disabled={loading}
                                className="btn btn-secondary flex-1 sm:flex-initial flex items-center justify-center gap-2 whitespace-nowrap"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"></path><path d="M3 3v5h5"></path></svg>
                                Reset
                            </button>
                        )}
                    </div>
                </form>

                {(startDate || endDate) && (
                    <div className="mt-4 pt-4 border-t border-[var(--border-color)] flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                        <span className="inline-block w-2.5 h-2.5 rounded-full bg-[var(--primary-500)] animate-pulse"></span>
                        <span>
                            Periode Terpilih: <strong>{startDate ? new Date(startDate).toLocaleDateString('id-ID', { dateStyle: 'medium' }) : 'Awal'}</strong> s/d <strong>{endDate ? new Date(endDate).toLocaleDateString('id-ID', { dateStyle: 'medium' }) : 'Sekarang'}</strong>. Data tabel dan file Excel yang diexport akan mencakup rentang tanggal ini.
                        </span>
                    </div>
                )}
            </div>

            {loading ? (
                <div className="py-16 text-center text-[var(--text-secondary)]">
                    <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-[var(--primary-500)] border-t-transparent mb-4"></div>
                    <p>Memuat data laporan...</p>
                </div>
            ) : reportData ? (
                <>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
                        <div className="glass-card flex flex-col justify-center items-center text-center p-6 border border-[var(--primary-500)]/20 shadow-[0_4px_20px_rgba(225,29,72,0.1)]">
                            <span className="text-[var(--text-secondary)] font-bold text-xs md:text-sm uppercase tracking-wider mb-2 truncate max-w-full text-center" title="Total Sesi Charging">Total Sesi Charging</span>
                            <span className="text-2xl md:text-3xl lg:text-4xl font-extrabold text-[var(--primary-500)] truncate max-w-full" title={reportData.summary.totalCycles}>{reportData.summary.totalCycles}</span>
                        </div>
                        <div className="glass-card flex flex-col justify-center items-center text-center p-6 border border-amber-500/20 shadow-[0_4px_20px_rgba(245,158,11,0.1)]">
                            <span className="text-[var(--text-secondary)] font-bold text-xs md:text-sm uppercase tracking-wider mb-2 truncate max-w-full text-center" title="Total Energi (kWh)">Total Energi (kWh)</span>
                            <span className="text-2xl md:text-3xl lg:text-4xl font-extrabold text-amber-500 truncate max-w-full" title={reportData.summary.totalEnergy.toFixed(2)}>{reportData.summary.totalEnergy.toFixed(2)}</span>
                        </div>
                        <div className="glass-card flex flex-col justify-center items-center text-center p-6 border border-emerald-500/20 shadow-[0_4px_20px_rgba(16,185,129,0.1)]">
                            <span className="text-[var(--text-secondary)] font-bold text-xs md:text-sm uppercase tracking-wider mb-2 truncate max-w-full text-center" title="Total Biaya Charging">Total Biaya Charging</span>
                            <span className="text-2xl md:text-3xl lg:text-4xl font-extrabold text-emerald-500 truncate max-w-full" title={formatCurrency(reportData.summary.totalCost)}>{formatCurrency(reportData.summary.totalCost)}</span>
                        </div>
                    </div>

                    <div className="table-container">
                        <table>
                            <thead>
                                <tr>
                                    <th>Kode Kendaraan</th>
                                    <th>Nomor Polisi</th>
                                    <th>Total Jarak (km)</th>
                                    <th>Total Energi (kWh)</th>
                                    <th>Total Biaya (Rp)</th>
                                    <th>Jml Charging</th>
                                </tr>
                            </thead>
                            <tbody>
                                {reportData.byVehicle.map(v => (
                                    <tr key={v.vehicle_kode} className="hover:bg-[var(--primary-500)]/[0.05] transition-colors relative">
                                        <td className="font-bold text-[var(--primary-500)]" data-label="Kode Kendaraan">{v.vehicle_kode}</td>
                                        <td className="font-semibold" data-label="Nomor Polisi">{v.nomor_polisi}</td>
                                        <td data-label="Total Jarak (km)">{v.total_distance} km</td>
                                        <td data-label="Total Energi (kWh)">{v.total_energy.toFixed(2)} kWh</td>
                                        <td className="font-semibold text-emerald-500 dark:text-emerald-400" data-label="Total Biaya (Rp)">{formatCurrency(v.total_cost)}</td>
                                        <td data-label="Jml Charging">{v.charge_count}x</td>
                                    </tr>
                                ))}
                                {reportData.byVehicle.length === 0 && (
                                    <tr><td colSpan="6" className="text-center py-8 text-[var(--text-secondary)]">Tidak ada data laporan untuk periode yang dipilih</td></tr>
                                )}
                            </tbody>
                            {reportData.byVehicle.length > 0 && (
                                <tfoot>
                                    <tr className="font-bold bg-[var(--primary-500)]/[0.08] border-t-2 border-[var(--primary-500)]/30">
                                        <td colSpan="2" className="text-center font-bold text-[var(--primary-500)]">TOTAL</td>
                                        <td className="font-semibold">{reportData.byVehicle.reduce((acc, v) => acc + (v.total_distance || 0), 0)} km</td>
                                        <td className="font-semibold">{reportData.summary.totalEnergy.toFixed(2)} kWh</td>
                                        <td className="font-semibold text-emerald-500 dark:text-emerald-400">{formatCurrency(reportData.summary.totalCost)}</td>
                                        <td className="font-semibold">{reportData.summary.totalCycles}x</td>
                                    </tr>
                                </tfoot>
                            )}
                        </table>
                    </div>
                </>
            ) : null}
        </div>
    );
};

export default Reports;
