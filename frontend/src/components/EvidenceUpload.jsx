import React, { useState, useRef, useEffect } from 'react';
import { Camera, Image as ImageIcon, CheckCircle, Trash2, RefreshCw, Loader2, ZoomIn, X } from 'lucide-react';
import { compressImage } from '../utils/imageCompressor';

const EvidenceUpload = ({
    label = 'Foto Evidence',
    description = 'Ambil foto langsung atau pilih dari galeri perangkat',
    onFileSelect,
    required = false,
    initialPreviewUrl = null
}) => {
    const [previewUrl, setPreviewUrl] = useState(initialPreviewUrl);
    const [fileInfo, setFileInfo] = useState(null);
    const [isProcessing, setIsProcessing] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const [isZoomOpen, setIsZoomOpen] = useState(false);

    const cameraInputRef = useRef(null);
    const galleryInputRef = useRef(null);

    // Clean up created object URLs
    useEffect(() => {
        return () => {
            if (previewUrl && previewUrl.startsWith('blob:')) {
                URL.revokeObjectURL(previewUrl);
            }
        };
    }, [previewUrl]);

    const handleFileProcess = async (selectedFile) => {
        if (!selectedFile) return;

        setErrorMsg('');
        setIsProcessing(true);

        try {
            const result = await compressImage(selectedFile, {
                maxWidth: 1920,
                maxHeight: 1920,
                quality: 0.82
            });

            if (previewUrl && previewUrl.startsWith('blob:')) {
                URL.revokeObjectURL(previewUrl);
            }

            setPreviewUrl(result.previewUrl);
            setFileInfo({
                name: result.file.name,
                originalSize: result.originalSize,
                compressedSize: result.compressedSize
            });

            if (onFileSelect) {
                onFileSelect(result.file);
            }
        } catch (err) {
            console.error('Evidence processing error:', err);
            setErrorMsg(err.message || 'Gagal memproses gambar');
        } finally {
            setIsProcessing(false);
            // Reset input values so the same file or retake can be triggered again
            if (cameraInputRef.current) cameraInputRef.current.value = '';
            if (galleryInputRef.current) galleryInputRef.current.value = '';
        }
    };

    const handleRemove = () => {
        if (previewUrl && previewUrl.startsWith('blob:')) {
            URL.revokeObjectURL(previewUrl);
        }
        setPreviewUrl(null);
        setFileInfo(null);
        setErrorMsg('');
        if (onFileSelect) {
            onFileSelect(null);
        }
        if (cameraInputRef.current) cameraInputRef.current.value = '';
        if (galleryInputRef.current) galleryInputRef.current.value = '';
    };

    const formatBytes = (bytes) => {
        if (!bytes) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
    };

    return (
        <div className="form-group mb-4">
            <div className="flex items-center justify-between mb-1.5">
                <label className="flex items-center gap-2 font-medium text-sm text-[var(--text-primary)]">
                    <Camera size={18} className="text-[var(--primary-500)]" />
                    {label} {required && <span className="text-rose-500">*</span>}
                </label>
                {previewUrl && (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                        <CheckCircle size={12} /> Foto Siap
                    </span>
                )}
            </div>

            {description && (
                <p className="text-xs text-[var(--text-secondary)] mb-3">
                    {description}
                </p>
            )}

            {/* Hidden Inputs */}
            {/* Camera input with capture="environment" for rear mobile camera */}
            <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => handleFileProcess(e.target.files?.[0])}
            />

            {/* File/Gallery input without capture attribute */}
            <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleFileProcess(e.target.files?.[0])}
            />

            {/* Processing State */}
            {isProcessing && (
                <div className="p-6 rounded-xl border border-[var(--border-color)] bg-[var(--surface-color)] flex flex-col items-center justify-center text-center gap-2">
                    <Loader2 size={28} className="animate-spin text-[var(--primary-500)]" />
                    <span className="text-sm font-medium text-[var(--text-primary)]">Mengoptimalkan resolusi foto...</span>
                    <span className="text-xs text-[var(--text-secondary)]">Mengurangi ukuran foto agar pengiriman cepat & aman</span>
                </div>
            )}

            {/* Empty State: Choose between Camera or Gallery */}
            {!isProcessing && !previewUrl && (
                <div className="rounded-xl border-2 border-dashed border-[var(--border-color)] bg-[var(--surface-color)] p-4 sm:p-6 transition-all hover:border-[var(--primary-500)]/50">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <button
                            type="button"
                            onClick={() => cameraInputRef.current?.click()}
                            className="flex items-center justify-center gap-2.5 py-3 px-4 rounded-lg bg-[var(--primary-500)] text-white hover:bg-[var(--primary-600)] transition-all font-medium text-sm shadow-sm active:scale-95"
                        >
                            <Camera size={18} />
                            <span>Buka Kamera HP</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => galleryInputRef.current?.click()}
                            className="flex items-center justify-center gap-2.5 py-3 px-4 rounded-lg border border-[var(--border-color)] bg-[var(--bg-color)] text-[var(--text-primary)] hover:bg-[var(--border-color)] transition-all font-medium text-sm active:scale-95"
                        >
                            <ImageIcon size={18} className="text-[var(--text-secondary)]" />
                            <span>Pilih File / Galeri</span>
                        </button>
                    </div>

                    <div className="text-center mt-3">
                        <span className="text-[11px] text-[var(--text-secondary)]">
                            Format JPG/PNG • Otomatis dioptimalkan untuk upload cepat
                        </span>
                    </div>
                </div>
            )}

            {/* Preview State: Display image with info & actions */}
            {!isProcessing && previewUrl && (
                <div className="rounded-xl border border-[var(--border-color)] bg-[var(--surface-color)] p-3 overflow-hidden shadow-sm">
                    <div className="relative group rounded-lg overflow-hidden bg-black/5 aspect-video sm:aspect-[16/9] max-h-56 flex items-center justify-center">
                        <img
                            src={previewUrl}
                            alt="Preview Evidence"
                            className="w-full h-full object-contain cursor-pointer"
                            onClick={() => setIsZoomOpen(true)}
                        />
                        <button
                            type="button"
                            onClick={() => setIsZoomOpen(true)}
                            className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-black/60 text-white hover:bg-black/80 transition-all text-xs flex items-center gap-1 backdrop-blur-sm"
                            title="Perbesar Foto"
                        >
                            <ZoomIn size={14} /> Lihat Penuh
                        </button>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mt-3 pt-2 border-t border-[var(--border-color)]">
                        <div className="text-xs text-[var(--text-secondary)]">
                            {fileInfo && (
                                <p className="m-0 truncate max-w-xs">
                                    <span className="text-[var(--text-primary)] font-medium">Ukuran: </span>
                                    {formatBytes(fileInfo.compressedSize)}
                                    {fileInfo.originalSize > fileInfo.compressedSize && (
                                        <span className="text-emerald-600 dark:text-emerald-400 ml-1">
                                            (hemat {Math.round((1 - fileInfo.compressedSize / fileInfo.originalSize) * 100)}%)
                                        </span>
                                    )}
                                </p>
                            )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                            <button
                                type="button"
                                onClick={() => cameraInputRef.current?.click()}
                                className="px-2.5 py-1.5 rounded-md text-xs font-medium border border-[var(--border-color)] hover:bg-[var(--border-color)] text-[var(--text-primary)] transition-all flex items-center gap-1.5"
                                title="Foto Ulang"
                            >
                                <RefreshCw size={13} /> Foto Ulang
                            </button>
                            <button
                                type="button"
                                onClick={() => galleryInputRef.current?.click()}
                                className="px-2.5 py-1.5 rounded-md text-xs font-medium border border-[var(--border-color)] hover:bg-[var(--border-color)] text-[var(--text-primary)] transition-all flex items-center gap-1.5"
                                title="Ganti File"
                            >
                                <ImageIcon size={13} /> Ganti File
                            </button>
                            <button
                                type="button"
                                onClick={handleRemove}
                                className="px-2.5 py-1.5 rounded-md text-xs font-medium bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 transition-all flex items-center gap-1.5"
                                title="Hapus"
                            >
                                <Trash2 size={13} /> Hapus
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {errorMsg && (
                <p className="text-xs text-rose-500 mt-1.5 font-medium">{errorMsg}</p>
            )}

            {/* Fullscreen Zoom Modal */}
            {isZoomOpen && (
                <div
                    className="fixed inset-0 z-[9999] bg-black/90 flex items-center justify-center p-4 backdrop-blur-sm"
                    onClick={() => setIsZoomOpen(false)}
                >
                    <button
                        type="button"
                        onClick={() => setIsZoomOpen(false)}
                        className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20 transition-all"
                        title="Tutup"
                    >
                        <X size={24} />
                    </button>
                    <img
                        src={previewUrl}
                        alt="Preview Zoom"
                        className="max-w-full max-h-[90vh] object-contain rounded-lg shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                    />
                </div>
            )}
        </div>
    );
};

export default EvidenceUpload;

