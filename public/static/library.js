document.addEventListener('DOMContentLoaded', () => {
    const dialog = document.getElementById('library');
    const list = document.getElementById('recipeList');
    const detail = document.getElementById('libraryDetail');
    const compact = window.matchMedia('(max-width: 1100px)');
    const tabs = [document.getElementById('historyBtn'), document.getElementById('favoritesBtn')];
    let current;
    let selectedRow;
    let loading;
    const status = document.getElementById('libraryStatus');

    async function get(path, signal) {
        const response = await fetch(path, {signal}).catch(() => { throw new Error('No services are available right now. Please try again later.'); });
        if (!response.ok) throw new Error(response.status === 401 ? 'Please log in to view your recipes.' : 'No services are available right now. Please try again later.');
        return response.json();
    }

    function showLibrary() {
        if (dialog.open && dialog.matches(':modal') === !compact.matches) return;
        if (dialog.open) dialog.close();
        if (compact.matches) dialog.show();
        else dialog.showModal();
    }

    compact.addEventListener('change', () => {
        if (dialog.open) showLibrary();
    });
    dialog.addEventListener('close', () => {
        if (dialog.open) return;
        loading?.abort();
        for (const tab of tabs) tab.setAttribute('aria-expanded', 'false');
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !event.defaultPrevented && compact.matches &&
            dialog.open && !document.querySelector('dialog:modal')) {
            dialog.close();
        }
    });

    async function openLibrary(favorites) {
        if (document.getElementById('authPanel') && document.getElementById('authBtn').dataset.loggedIn !== 'true') {
            document.getElementById('authPanel').showModal();
            return;
        }
        loading?.abort();
        loading = new AbortController();
        const {signal} = loading;
        document.getElementById('libraryTitle').textContent = favorites ? 'Favorites' : 'Recipe history';
        detail.hidden = true;
        list.hidden = false;
        list.replaceChildren();
        status.dataset.state = 'loading';
        status.textContent = 'Loading recipes…';
        status.classList.add('circle-loading');
        showLibrary();
        tabs.forEach((tab, index) => tab.setAttribute('aria-expanded', String(Boolean(index) === favorites)));
        dialog.querySelector('.library-body').scrollTop = 0;
        try {
            const data = await get(favorites ? '/api/favorites' : '/api/recipes', signal);
            if (signal.aborted) return;
            status.dataset.state = 'empty';
            status.textContent = data.recipes.length ? '' : (favorites
                ? 'Save a recipe to find it here later.'
                : 'Recipes you generate while signed in appear here.');
            for (const recipe of data.recipes) {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'recipe-row';
                const title = document.createElement('strong');
                title.className = 'recipe-row-title';
                title.setAttribute('data-user-content', '');
                title.textContent = recipe.title;
                const ingredients = document.createElement('span');
                ingredients.className = 'recipe-row-ingredients';
                ingredients.setAttribute('data-user-content', '');
                ingredients.textContent = recipe.ingredients;
                button.append(title, ingredients);
                button.onclick = async () => {
                    button.disabled = true;
                    status.dataset.state = 'loading';
                    status.textContent = 'Loading recipe…';
                    status.classList.add('circle-loading');
                    try {
                        const selected = await get(`/api/recipes/${recipe.id}`, signal);
                        if (signal.aborted) return;
                        status.textContent = '';
                        if (!window.marked || !window.DOMPurify) throw new Error('Recipe viewer could not load. Please refresh and try again.');
                        current = selected;
                        selectedRow = button;
                        document.getElementById('libraryFavorite').setAttribute('aria-pressed', String(Boolean(selected.favorite)));
                        list.hidden = true;
                        detail.hidden = false;
                        document.getElementById('libraryRecipe').innerHTML = DOMPurify.sanitize(marked.parse(selected.recipe));
                        document.getElementById('libraryFavorite').textContent = selected.favorite ? 'Remove from favorites' : 'Add to favorites';
                        document.getElementById('libraryCooking').hidden = !selected.steps?.length;
                        document.getElementById('libraryBack').focus();
                    } catch (error) {
                        if (!signal.aborted) {
                            status.dataset.state = 'error';
                            status.textContent = error.message;
                        }
                    } finally {
                        if (!signal.aborted) status.classList.remove('circle-loading');
                        button.disabled = false;
                    }
                };
                list.append(button);
            }
        } catch (error) {
            if (!signal.aborted) {
                status.dataset.state = 'error';
                status.textContent = error.message;
            }
        } finally { if (!signal.aborted) status.classList.remove('circle-loading'); }
    }

    document.getElementById('libraryCooking').onclick = () => {
        document.dispatchEvent(new CustomEvent('cooking:start', {detail: current}));
    };
    document.getElementById('libraryFavorite').onclick = async event => {
        const button = event.currentTarget;
        const recipe = current;
        button.disabled = true;
        try {
            const response = await fetch(`/api/recipes/${recipe.id}/favorite`, {
                method: recipe.favorite ? 'DELETE' : 'POST',
                headers: {'X-CSRF-Token': document.querySelector('meta[name="csrf-token"]').content}
            });
            if (!response.ok) throw new Error('Could not update favorite. Please try again.');
            recipe.favorite = !recipe.favorite;
            if (current !== recipe || !dialog.open || detail.hidden) return;
            button.setAttribute('aria-pressed', String(recipe.favorite));
            button.textContent = recipe.favorite ? 'Remove from favorites' : 'Add to favorites';
            if (recipe.favorite) window.animateFavorite(detail, button);
            else window.showRemoved();
        } catch (error) {
            if (current === recipe && dialog.open && !detail.hidden) {
                status.dataset.state = 'error';
                status.textContent = error.message;
                status.scrollIntoView({block: 'nearest'});
            }
        }
        finally { button.disabled = false; }
    };

    tabs.forEach((tab, index) => {
        tab.onclick = event => {
            event.preventDefault();
            openLibrary(Boolean(index));
        };
    });
    document.getElementById('closeLibrary').onclick = () => dialog.close();
    document.getElementById('libraryBack').onclick = () => {
        detail.hidden = true;
        list.hidden = false;
        status.textContent = '';
        selectedRow?.focus();
    };
    const requested = new URLSearchParams(location.search).get('library');
    if (requested === 'history' || requested === 'favorites') openLibrary(requested === 'favorites');
});
