import { useEffect, useState } from 'react';
import { Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material';

// What was submitted, to look at (client brief, 2 Dec 2026): photos as thumbnails that open
// full size, videos that play, and documents (PDFs, passport pages, vet reports) that open in a
// viewer. `load()` answers { photos, videos, medicalDocuments, passportFile }, each a list of
// { assetId, name, url, extension } (the server checks who may see them and hides what they may
// not: services/CatsService.js getCatFileLinks and RescuerPortalService.js getPortalFileLinks).
// `reloadKey` makes it load again, e.g. after a file was added or removed.

const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'gif', 'webp'];
const VIDEO_EXTENSIONS = ['mp4', 'm4v', 'mov', 'webm'];

const SECTIONS = [
    { kind: 'photos', title: 'Photos' },
    { kind: 'videos', title: 'Videos' },
    { kind: 'medicalDocuments', title: 'Vet reports and other documents' },
    { kind: 'passportFile', title: 'Passport pages' },
    // An applicant's ID, on an application (the server answers it to Admins only).
    { kind: 'idDocuments', title: 'ID documents' },
];

// Monday gives the extension with its dot (".png"), the file name without.
const extensionOf = (file) => String(file.extension ?? file.name?.split('.').pop() ?? '').replace(/^\./, '').toLowerCase();

// A document opens in the viewer when the browser can show it (a PDF or a picture), else in a new tab.
function canViewInPage(file) {
    const extension = extensionOf(file);

    return extension === 'pdf' || IMAGE_EXTENSIONS.includes(extension);
}

function Viewer({ file, onClose }) {
    const extension = extensionOf(file);
    // A PDF or a large picture takes a few seconds to open: a spinner shows until the browser has loaded it.
    const [loaded, setLoaded] = useState(false);

    return (
        <Dialog open onClose={onClose} maxWidth="lg" fullWidth>
            <DialogTitle sx={{ fontSize: '1rem', overflowWrap: 'anywhere' }}>{file.name}</DialogTitle>

            <DialogContent dividers sx={{ p: 0, position: 'relative', display: 'flex', justifyContent: 'center', bgcolor: 'action.hover', minHeight: '40vh' }}>
                {!loaded && (
                    <Stack spacing={1.5} sx={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
                        <CircularProgress size={32} sx={{ color: 'text.secondary' }} />
                        <Typography variant="body2" color="text.secondary">
                            Opening the file...
                        </Typography>
                    </Stack>
                )}

                {extension === 'pdf' ? (
                    <Box component="iframe" src={file.url} title={file.name} onLoad={() => setLoaded(true)} sx={{ width: '100%', height: '75vh', border: 0 }} />
                ) : (
                    <Box component="img" src={file.url} alt={file.name} onLoad={() => setLoaded(true)} onError={() => setLoaded(true)} sx={{ maxWidth: '100%', maxHeight: '75vh', objectFit: 'contain' }} />
                )}
            </DialogContent>

            <DialogActions>
                <Button component="a" href={file.url} target="_blank" rel="noopener noreferrer">
                    Open in a new tab
                </Button>
                <Button onClick={onClose}>Close</Button>
            </DialogActions>
        </Dialog>
    );
}

function SubmittedFiles({ load, reloadKey = 0 }) {
    const [links, setLinks] = useState(null);
    const [error, setError] = useState(null);
    const [open, setOpen] = useState(null);

    useEffect(() => {
        let cancelled = false;

        load()
            .then((data) => {
                if (!cancelled) {
                    setLinks(data);
                    setError(null);
                }
            })
            .catch((err) => {
                console.error('Failed to load the files:', err);

                if (!cancelled) setError(err.message || 'Failed to load the files.');
            });

        return () => {
            cancelled = true;
        };
        // `load` is a new function on each render of the page; the files reload only with `reloadKey`.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [reloadKey]);

    if (error) return <Alert severity="warning">{error}</Alert>;

    if (!links) {
        return (
            <Stack sx={{ alignItems: 'center', py: 2 }}>
                <CircularProgress size={22} sx={{ color: 'text.secondary' }} />
            </Stack>
        );
    }

    const sections = SECTIONS.filter((section) => (links[section.kind] ?? []).length > 0);

    if (sections.length === 0) return <Typography color="text.secondary">No files were submitted yet.</Typography>;

    return (
        <Stack spacing={2.5}>
            {sections.map(({ kind, title }) => {
                const files = links[kind];

                return (
                    <Box key={kind}>
                        <Typography variant="subtitle2" sx={{ mb: 1 }}>
                            {title} ({files.length})
                        </Typography>

                        {kind === 'photos' && (
                            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: 1 }}>
                                {files.map((file) =>
                                    file.url && IMAGE_EXTENSIONS.includes(extensionOf(file)) ? (
                                        <Box
                                            key={file.assetId}
                                            component="button"
                                            type="button"
                                            onClick={() => setOpen(file)}
                                            aria-label={`Open ${file.name}`}
                                            sx={{ p: 0, border: 1, borderColor: 'divider', borderRadius: 1, overflow: 'hidden', cursor: 'zoom-in', bgcolor: 'action.hover', aspectRatio: '1', display: 'block' }}
                                        >
                                            <Box component="img" src={file.url} alt={file.name} loading="lazy" sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                                        </Box>
                                    ) : (
                                        <Button key={file.assetId} size="small" component="a" href={file.url ?? undefined} target="_blank" rel="noopener noreferrer" disabled={!file.url} sx={{ textTransform: 'none', overflowWrap: 'anywhere' }}>
                                            {file.name}
                                        </Button>
                                    ),
                                )}
                            </Box>
                        )}

                        {kind === 'videos' && (
                            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 1.5 }}>
                                {files.map((file) =>
                                    file.url && VIDEO_EXTENSIONS.includes(extensionOf(file)) ? (
                                        <Box key={file.assetId}>
                                            <Box component="video" src={file.url} controls preload="metadata" playsInline sx={{ width: '100%', borderRadius: 1, bgcolor: 'common.black', display: 'block' }} />
                                            <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
                                                {file.name}
                                            </Typography>
                                        </Box>
                                    ) : (
                                        <Button key={file.assetId} size="small" component="a" href={file.url ?? undefined} target="_blank" rel="noopener noreferrer" disabled={!file.url} sx={{ textTransform: 'none', overflowWrap: 'anywhere' }}>
                                            {file.name}
                                        </Button>
                                    ),
                                )}
                            </Box>
                        )}

                        {(kind === 'medicalDocuments' || kind === 'passportFile' || kind === 'idDocuments') && (
                            <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
                                {files.map((file) => (
                                    <Stack key={file.assetId} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                                        <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
                                            {file.name}
                                        </Typography>
                                        {file.url &&
                                            (canViewInPage(file) ? (
                                                <Button size="small" onClick={() => setOpen(file)}>
                                                    View
                                                </Button>
                                            ) : (
                                                <Button size="small" component="a" href={file.url} target="_blank" rel="noopener noreferrer">
                                                    Open
                                                </Button>
                                            ))}
                                    </Stack>
                                ))}
                            </Stack>
                        )}
                    </Box>
                );
            })}

            {open && <Viewer file={open} onClose={() => setOpen(null)} />}
        </Stack>
    );
}

export default SubmittedFiles;
