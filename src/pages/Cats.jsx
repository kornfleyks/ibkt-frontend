import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import {
    Button,
    Card,
    CardContent,
    Stack,
    Tabs,
    Tab,
    Typography
} from '@mui/material';

import { AddIcon } from '../components/icons';
import SearchField from '../components/Common/SearchField';
import OrderByDateField from '../components/Common/OrderByDateField';
import useCreationOrder from '../hooks/useCreationOrder';
import { sortByCreationDate } from '../utils/creationOrder';

import PageHeader from '../components/PageHeader';
import ShareCatFormButton from '../components/CatForm/ShareCatFormButton';

import CatsGrid from '../components/Cats/CatsGrid';
import AddCatDialog from '../components/Cats/AddCatDialog/AddCatDialog';

import { getCats } from '../services/CatsService';
import { CATS_STATUS_OPTIONS } from '../constants/statuses/catsStatuses';
import { searchText } from '../utils/searchText';

import { useLoading } from '../context/LoadingContext';
import useAuth from '../hooks/useAuth';
import { canSeeSensitiveFields, isAdminRole } from '../constants/roles';
import useTabParam from '../hooks/useTabParam';
import { slugify } from '../utils/slugify';

const TABS = [
    { label: 'All', slug: 'all', status: null },
    ...Object.values(CATS_STATUS_OPTIONS.STATUS).map((status) => ({
        label: status,
        slug: slugify(status),
        status,
    })),
];

function Cats() {

    const { user } = useAuth();

    const [cats, setCats] = useState([]);
    const [addCatOpen, setAddCatOpen] = useState(false);
    const [tab, setTab] = useTabParam(TABS);
    // Kept in the URL (?q=) so it survives a reload and can be linked to.
    const [searchParams, setSearchParams] = useSearchParams();
    const search = searchParams.get('q') ?? '';
    // The order by date added, also kept in the URL (?sort=oldest).
    const [sort, setSort] = useCreationOrder();

    const {
        showLoading,
        hideLoading
    } = useLoading();

    async function loadCats() {

        showLoading('Loading cats...');

        try {

            const data = await getCats();

            setCats(data);

        }

        finally {

            hideLoading();

        }

    }



    useEffect(() => {

        loadCats();

    }, []);

    function setSearch(value) {
        setSearchParams((current) => {
            const next = new URLSearchParams(current);

            if (value) {
                next.set('q', value);
            } else {
                next.delete('q');
            }

            return next;
        }, { replace: true });
    }

    const searchIndex = useMemo(() => new Map(cats.map((cat) => [cat.id, searchText(cat)])), [cats]);
    const term = search.trim().toLowerCase();
    const matching = cats.filter((cat) => !term || searchIndex.get(cat.id)?.includes(term));
    const inTab = TABS[tab].status === null
        ? matching
        : matching.filter((cat) => cat.status === TABS[tab].status);
    const visibleCats = sortByCreationDate(inTab, sort);



    return (

        <>

        <PageHeader

            title="Cats"

            subtitle="Manage rescue cats"


            actions={
                <Stack direction="row" spacing={1}>
                    {isAdminRole(user?.role) && <ShareCatFormButton />}
                    <Button

                    variant="contained"

                    startIcon={<AddIcon />}

                    onClick={() => setAddCatOpen(true)}

                    sx={{

                        minWidth: 140

                    }}

                >

                    Add Cat

                </Button>
                </Stack>
            }

        />

        <Card sx={{ mb: 3 }}>
            <CardContent sx={{ '&:last-child': { pb: 2 } }}>
                <Stack spacing={2}>
                <Tabs
                    value={tab}
                    onChange={(event, newValue) => setTab(newValue)}
                    variant="scrollable"
                    scrollButtons="auto"
                >
                    {TABS.map((item) => (
                        <Tab
                            key={item.label}
                            label={`${item.label} (${(item.status === null ? matching : matching.filter((cat) => cat.status === item.status)).length})`}
                        />
                    ))}
                </Tabs>

                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <SearchField
                    id="cats-search"
                    size="small"
                    label="Search cats"
                    placeholder={canSeeSensitiveFields(user?.role) ? 'Name, breed, colour, microchip, rescuer...' : 'Name, breed, colour, rescuer...'}
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    sx={{ flex: 1, maxWidth: { sm: 420 } }}
                />

                <OrderByDateField value={sort} onChange={setSort} />
                </Stack>
                </Stack>
            </CardContent>
        </Card>

        {visibleCats.length === 0 ? (
            <Typography color="text.secondary">
                {term ? `No cats match "${search.trim()}".` : 'No cats in this status.'}
            </Typography>
        ) : (
            <CatsGrid

                cats={visibleCats}

            />
        )}

            <AddCatDialog

                open={addCatOpen}

                onClose={() => setAddCatOpen(false)}

                onCreated={loadCats}

            />

        </>

    );

}


export default Cats;
