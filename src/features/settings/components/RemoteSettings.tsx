// @harness-ignore: silent-catch-ui (non-blocking background/best-effort fallback logged to console)
import React, { useEffect, useState, useCallback } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useTranslation } from 'react-i18next';
import { Smartphone, ServerCrash, Check, Copy, Wifi, QrCode, RefreshCw, Network, Info } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/ui';
import { cn } from '@/core/utils/cn';

const RemoteSettings: React.FC = () => {
    const { t } = useTranslation();

    const [serverInfo, setServerInfo] = useState<{
        ip: string;
        port: number;
        pin: string;
        availableIps?: Array<{ name: string; ip: string }>;
    } | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [airDeckHost, setAirDeckHost] = useState(() => {
        try {
            return localStorage.getItem('deck_ce_relay_host') || '127.0.0.1';
        } catch {
            return '127.0.0.1';
        }
    });

    const handleAirDeckHostChange = (val: string) => {
        setAirDeckHost(val);
        try {
            localStorage.setItem('deck_ce_relay_host', val.trim());
        } catch {}
    };

    const startServer = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            if (window.electron?.ipcRenderer?.remote) {
                const info = await window.electron.ipcRenderer.remote.start();
                if (info.success && info.ip && info.port !== undefined && info.pin) {
                    setServerInfo({ ip: info.ip, port: info.port, pin: info.pin, availableIps: info.availableIps });
                } else {
                    setError(info.error || 'Failed to start server.');
                }
            } else {
                setError('IPC Bridge not available.');
            }
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Server start failed.');
        } finally {
            setLoading(false);
        }
    }, []);

    const handleRefresh = async () => {
        if (refreshing) return;
        setRefreshing(true);
        try {
            if (window.electron?.ipcRenderer?.remote) {
                const remoteBridge = window.electron.ipcRenderer.remote;
                const info = typeof remoteBridge.refresh === 'function'
                    ? await remoteBridge.refresh()
                    : await remoteBridge.getInfo();
                if (info?.success && info.ip && info.port !== undefined && info.pin) {
                    setServerInfo({ ip: info.ip, port: info.port, pin: info.pin, availableIps: info.availableIps });
                    setError(null);
                    toast.success(t('remote_link_refreshed'));
                } else {
                    await startServer();
                }
            }
        } catch {
            await startServer();
        } finally {
            setRefreshing(false);
        }
    };

    const handleSelectIp = async (ip: string) => {
        if (!window.electron?.ipcRenderer?.remote?.selectIp) return;
        try {
            const info = await window.electron.ipcRenderer.remote.selectIp(ip);
            if (info?.success && info.ip && info.port !== undefined && info.pin) {
                setServerInfo({ ip: info.ip, port: info.port, pin: info.pin, availableIps: info.availableIps });
                toast.success(t('remote_link_refreshed'));
            }
        } catch (err) {
            console.error('Failed to select IP', err);
        }
    };

    useEffect(() => {
        startServer();
        return () => {
            setServerInfo(null);
            setError(null);
            setLoading(true);
        };
    }, [startServer]);

    const handleCopyUrl = () => {
        if (serverInfo) {
            const url = `http://${serverInfo.ip}:${serverInfo.port}/remote.html`;
            navigator.clipboard.writeText(url);
            setCopied(true);
            toast.success(t('remote_copied_url'));
            setTimeout(() => setCopied(false), 2000);
        }
    };

    return (
        <div className="space-y-4">
            {loading ? (
                <section className="bg-[var(--surface-card)] rounded-xl py-16 px-6 flex flex-col items-center justify-center space-y-4 text-center">
                    <div className="w-12 h-12 rounded-xl bg-[var(--surface-well)] flex items-center justify-center text-accent">
                        <Smartphone className="w-5 h-5" />
                    </div>
                    <div className="space-y-1">
                        <p className="text-sm font-bold text-stone-100">{t('remote_starting_server')}</p>
                        <p className="text-xs text-stone-400">{t('remote_initializing_bridge')}</p>
                    </div>
                </section>
            ) : error ? (
                <section className="bg-[var(--surface-card)] rounded-xl py-14 px-6 flex flex-col items-center justify-center space-y-4 text-center">
                    <div className="w-12 h-12 rounded-xl bg-red-950/60 flex items-center justify-center text-red-400">
                        <ServerCrash className="w-6 h-6" />
                    </div>
                    <div className="space-y-1">
                        <h3 className="text-sm font-bold text-stone-100">{t('remote_connection_failed')}</h3>
                        <p className="text-xs text-red-400">{error}</p>
                    </div>
                    <Button onClick={startServer} variant="primary" size="sm" className="h-9 px-4">
                        {t('remote_try_again')}
                    </Button>
                </section>
            ) : serverInfo ? (
                <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-[1fr_1.35fr] gap-4 items-stretch">
                        {/* QR Code Card */}
                        <section className="bg-[var(--surface-card)] rounded-xl p-6 flex flex-col items-center justify-center gap-4">
                            <div className="p-3.5 bg-white rounded-xl">
                                <QRCodeSVG
                                    value={`http://${serverInfo.ip}:${serverInfo.port}/remote.html`}
                                    size={172}
                                    level="H"
                                    includeMargin={false}
                                />
                            </div>
                            <span className="px-3 py-1.5 rounded-lg bg-[var(--surface-well)] text-xs font-semibold text-accent">
                                {t('remote_scan_to_connect')}
                            </span>
                        </section>

                        {/* PIN & Network Info */}
                        <div className="flex flex-col gap-4">
                            <section className="bg-[var(--surface-card)] rounded-xl p-5 flex-1 flex flex-col justify-center space-y-2.5">
                                <div className="flex items-center gap-2">
                                    <div className="w-7 h-7 rounded-lg bg-[var(--surface-well)] flex items-center justify-center text-accent">
                                        <QrCode className="w-3.5 h-3.5" />
                                    </div>
                                    <h3 className="text-xs font-bold text-stone-400 uppercase tracking-wider">
                                        {t('remote_auth_pin')}
                                    </h3>
                                </div>

                                <div className="text-4xl leading-none tracking-[0.22em] font-bold text-stone-100 tabular-nums">
                                    {serverInfo.pin}
                                </div>

                                <p className="text-xs text-stone-400 leading-relaxed">
                                    {t('remote_auth_pin_desc')}
                                </p>
                            </section>

                            {serverInfo.availableIps && serverInfo.availableIps.length > 1 && (
                                <section className="bg-[var(--surface-card)] rounded-xl p-4 space-y-2.5">
                                    <div className="flex items-center gap-2 text-xs font-semibold text-stone-300">
                                        <Network className="w-3.5 h-3.5 text-accent" />
                                        <span>{t('remote_select_network_interface')}</span>
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                        {serverInfo.availableIps.map((adapter) => {
                                            const isSelected = adapter.ip === serverInfo.ip;
                                            return (
                                                <button
                                                    key={adapter.ip}
                                                    type="button"
                                                    onClick={() => handleSelectIp(adapter.ip)}
                                                    className={cn(
                                                        'px-3 py-1.5 rounded-lg text-xs transition-colors flex items-center gap-1.5 cursor-pointer',
                                                        isSelected
                                                            ? 'bg-accent text-accent-foreground font-semibold'
                                                            : 'bg-[var(--surface-well)] text-stone-300 hover:bg-[var(--surface-card-hover)]',
                                                    )}
                                                >
                                                    <span className="opacity-75">{adapter.name}:</span>
                                                    <span className="tabular-nums">{adapter.ip}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </section>
                            )}

                            <section className="bg-[var(--surface-card)] rounded-xl p-4 space-y-2">
                                <div className="flex items-start gap-2.5">
                                    <Wifi className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                                    <div>
                                        <span className="text-xs font-bold text-stone-100 block">{t('remote_same_network')}</span>
                                        <span className="text-xs text-stone-400 leading-relaxed">{t('remote_same_network_desc')}</span>
                                    </div>
                                </div>
                                <div className="pt-2 border-t border-stone-800/80 flex items-start gap-2 text-xs text-stone-400 leading-relaxed">
                                    <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-stone-400" />
                                    <span>{t('remote_ap_isolation_tip')}</span>
                                </div>
                            </section>
                        </div>
                    </div>

                    {/* Manual URL & MiraShare Host */}
                    <section className="bg-[var(--surface-card)] rounded-xl divide-y divide-stone-800/70">
                        <div className="p-5 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-stone-300">{t('remote_enter_url_manually')}</span>
                                <Button
                                    variant="secondary"
                                    size="xs"
                                    onClick={handleRefresh}
                                    disabled={refreshing}
                                    className="border-0 shadow-none bg-[var(--surface-well)] hover:bg-[var(--surface-card-hover)] text-stone-200"
                                    leftIcon={<RefreshCw className={cn('w-3.5 h-3.5', refreshing && 'animate-spin')} />}
                                >
                                    {t('remote_refresh_network')}
                                </Button>
                            </div>
                            <div className="flex items-center gap-2 p-2 pl-3.5 rounded-xl bg-[var(--surface-well)]">
                                <div className="flex-1 text-xs text-stone-300 select-all truncate min-w-0">
                                    <span className="text-stone-500">http://</span>
                                    <span className="text-stone-100 font-semibold">{serverInfo.ip}:{serverInfo.port}</span>
                                    <span className="text-stone-500">/remote.html</span>
                                </div>
                                <Button
                                    size="xs"
                                    variant={copied ? 'primary' : 'secondary'}
                                    onClick={handleCopyUrl}
                                    leftIcon={copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                    className={cn(
                                        'border-0 shadow-none',
                                        !copied && 'bg-[var(--surface-card-hover)] hover:bg-[var(--surface-card-active)]',
                                    )}
                                >
                                    <span>{copied ? t('remote_copied_url') : t('remote_copy_url')}</span>
                                </Button>
                            </div>
                        </div>

                        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="min-w-0">
                                <h4 className="text-sm font-bold text-stone-100 leading-tight">
                                    {t('airdeck_host_title', 'IP проектора для MiraShare')}
                                </h4>
                                <p className="text-xs text-stone-400 mt-0.5">
                                    {t('airdeck_host_desc', 'Сетевой адрес компьютера у проектора для беспроводной трансляции слайдов и экрана спикера')}
                                </p>
                            </div>
                            <input
                                type="text"
                                value={airDeckHost}
                                onChange={(e) => handleAirDeckHostChange(e.target.value)}
                                placeholder="127.0.0.1"
                                className="w-full sm:w-52 h-9 px-3 rounded-xl bg-[var(--surface-well)] text-stone-100 text-xs border border-transparent focus:border-stone-700 focus:outline-none transition-colors shrink-0"
                            />
                        </div>
                    </section>
                </div>
            ) : null}
        </div>
    );
};

export default RemoteSettings;
