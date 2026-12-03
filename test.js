const JELLYFIN_URL = "https://movie.pallabdev.in";
const TOKEN = "189f5fd29ce94983865e003694a1ac1a";

const url = new URL(`${JELLYFIN_URL}/Items`);

url.searchParams.set("IncludeItemTypes", "Movie");
url.searchParams.set("Recursive", "true");
url.searchParams.set("Limit", "10000");

const response = await fetch(url, {
    headers: {
        Authorization: `MediaBrowser Token="${TOKEN}"`,
    },
});

if (!response.ok) {
    throw new Error(
        `Jellyfin request failed: ${response.status} ${response.statusText}`
    );
}

const data = await response.json();

for (const movie of data.Items) {
    console.log(movie.Name);
}

console.log(`\nTotal movies: ${data.Items.length}`);
