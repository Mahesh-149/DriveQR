import {useEffect, useMemo, useState} from 'react';
import {Check, Copy, FileCode2, FolderTree} from 'lucide-react';
import {driveQrApi} from '../lib/api';

const SERVICES = [
  {
    name: 'service-registry',
    port: '8761',
    database: 'Stateless',
    routes: '/eureka/**',
    responsibility: 'Netflix Eureka Server for service discovery and health heartbeats',
  },
  {
    name: 'api-gateway',
    port: '8080',
    database: 'Stateless',
    routes: '/api/merchants/**, /api/qr/**, /api/transactions/**',
    responsibility: 'Spring Cloud Gateway entry point with global CORS & correlation logging',
  },
  {
    name: 'merchant-service',
    port: '8081',
    database: 'MySQL 8 · driveqr_merchant_db',
    routes: 'POST/GET/DELETE /api/merchants',
    responsibility: 'Saved merchant UPI VPA profiles with strict regex validation',
  },
  {
    name: 'qr-generator-service',
    port: '8082',
    database: 'Stateless (ZXing + OpenFeign)',
    routes: 'POST /api/qr/generate, GET /api/qr/image',
    responsibility: 'NPCI UPI deep link builder, ZXing PNG renderer, async ledger dispatch',
  },
  {
    name: 'transaction-service',
    port: '8083',
    database: 'MySQL 8 · driveqr_txn_db',
    routes: 'POST/GET/PATCH /api/transactions, /summary',
    responsibility: 'Paginated QR ledger with JPA Specifications filtering and summary metrics',
  },
  {
    name: 'driveqr-frontend',
    port: '5173',
    database: 'Browser SPA (Vite + React)',
    routes: 'Communicates exclusively via http://localhost:8080',
    responsibility: 'Decoupled operator console for QR generation, presets, and settlement tracking',
  },
];

export function ArchitectureView() {
  const [files, setFiles] = useState<string[]>([]);
  const [selectedFile, setSelectedFile] = useState<string>('');
  const [fileContent, setFileContent] = useState<string>('');
  const [loadingFiles, setLoadingFiles] = useState(true);
  const [loadingContent, setLoadingContent] = useState(false);
  const [filterText, setFilterText] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    driveQrApi
      .listArchitectureFiles()
      .then((res) => {
        if (!active) return;
        setFiles(res.files);
        const preferred =
          res.files.find((f) => f === 'docker-compose.yml') ??
          res.files.find((f) => f.endsWith('QrCodeService.java')) ??
          res.files[0] ??
          '';
        setSelectedFile(preferred);
      })
      .catch(() => {
        if (active) setFiles([]);
      })
      .finally(() => {
        if (active) setLoadingFiles(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedFile) return;
    let active = true;
    setLoadingContent(true);
    driveQrApi
      .getArchitectureFile(selectedFile)
      .then((res) => {
        if (active) setFileContent(res.content);
      })
      .catch(() => {
        if (active) setFileContent('// Unable to read file content.');
      })
      .finally(() => {
        if (active) setLoadingContent(false);
      });
    return () => {
      active = false;
    };
  }, [selectedFile]);

  const filteredFiles = useMemo(() => {
    const query = filterText.trim().toLowerCase();
    if (!query) return files;
    return files.filter((f) => f.toLowerCase().includes(query));
  }, [files, filterText]);

  const handleCopyCode = async () => {
    if (!fileContent) return;
    await navigator.clipboard.writeText(fileContent);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="space-y-6">
      {/* Service Topology Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Java 21 Spring Boot Microservices Topology</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Independent Maven services under <span className="font-mono text-slate-700">DriveQR/</span> ready for local Maven or Docker Compose deployment.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-2.5 pl-6 pr-3">Service</th>
                <th className="py-2.5 px-3">Port</th>
                <th className="py-2.5 px-3">Persistence</th>
                <th className="py-2.5 px-3">Routes / Contract</th>
                <th className="py-2.5 pl-3 pr-6">Responsibility</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {SERVICES.map((svc) => (
                <tr key={svc.name} className="hover:bg-slate-50/70">
                  <td className="py-3 pl-6 pr-3 font-mono font-medium text-slate-900 whitespace-nowrap">
                    {svc.name}
                  </td>
                  <td className="py-3 px-3 font-mono text-teal-700 tabular-nums whitespace-nowrap">
                    :{svc.port}
                  </td>
                  <td className="py-3 px-3 text-slate-600 whitespace-nowrap">{svc.database}</td>
                  <td className="py-3 px-3 font-mono text-slate-600">{svc.routes}</td>
                  <td className="py-3 pl-3 pr-6 text-slate-600">{svc.responsibility}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Live Monorepo File Explorer */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[520px]">
        <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col">
          <div className="p-4 border-b border-slate-200 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <FolderTree className="h-4 w-4 text-teal-700" />
              <span>DriveQR Monorepo ({files.length} files)</span>
            </div>
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Search Java, pom.xml, Docker..."
              className="w-full h-8 rounded-md border border-slate-200 px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div className="overflow-y-auto max-h-[460px] divide-y divide-slate-100">
            {loadingFiles ? (
              <div className="p-4 text-xs text-slate-500">Scanning DriveQR repository...</div>
            ) : filteredFiles.length === 0 ? (
              <div className="p-4 text-xs text-slate-500">No matching files found.</div>
            ) : (
              filteredFiles.map((filePath) => {
                const isSelected = filePath === selectedFile;
                return (
                  <button
                    key={filePath}
                    type="button"
                    onClick={() => setSelectedFile(filePath)}
                    className={`w-full text-left px-4 py-2 text-xs font-mono transition-colors flex items-center gap-2 cursor-pointer ${
                      isSelected
                        ? 'bg-teal-50 text-teal-900 font-medium'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <FileCode2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="truncate" title={filePath}>
                      {filePath}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="lg:col-span-8 flex flex-col bg-slate-950 text-slate-100">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-4">
            <span className="text-xs font-mono text-slate-300 truncate">
              DriveQR/{selectedFile || 'Select a file'}
            </span>
            <button
              type="button"
              onClick={handleCopyCode}
              disabled={!fileContent}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy File</span>
                </>
              )}
            </button>
          </div>

          <div className="flex-1 overflow-auto max-h-[480px] p-4">
            {loadingContent ? (
              <p className="text-xs font-mono text-slate-400">Loading source file...</p>
            ) : (
              <pre className="text-xs font-mono leading-relaxed text-slate-200 whitespace-pre">
                <code>{fileContent}</code>
              </pre>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
