// Your Letterboxd username should be but here
const LETTERBOXD_USERNAME = "username";

// Set this to true if you are already up to date, but want to prepare your local cache for future use.
// When a movie is rated on Taste, your local cache will be changed to true for that movie
// Set the value to null if it should be unchanged on update
const TASTE_DEFAULT_STATUS = null;

import got from "got";
import { parseDocument } from "htmlparser2";
import { selectAll, selectOne } from "css-select";
import { textContent } from "domutils";
import { findMovie, upsertMovie } from "./db.js";

const LETTERBOXD_FILMS_BASE = `https://letterboxd.com/${LETTERBOXD_USERNAME}/films/`;

let LETTERBOXD_MAX_PAGES = 0;

const getLetterboxdPage = async ({ page }) => {
  const url = `${LETTERBOXD_FILMS_BASE}${page > 1 ? `page/${page}/` : ""}`;
  const response = await got(url, { retry: { limit: 3 } });
  return parseDocument(response.body);
};

const handleLetterBoxdResponse = document => {
  if (!LETTERBOXD_MAX_PAGES) {
    LETTERBOXD_MAX_PAGES = parseInt(
      textContent(selectAll(".paginate-page:last-child", document)).trim()
    );
  }

  selectAll(".poster-list > li", document).forEach(li => {
    const img = selectOne("img.image", li);
    const poster = selectOne(".film-poster", li);
    const ratingEl = selectOne(".poster-viewingdata > .rating", li);

    const letterboxdId = parseInt(poster?.attribs["data-film-id"]);

    let letterboxdRating = 0;
    if (ratingEl) {
        const ratingStr = ratingEl.attribs.class;
        letterboxdRating = parseInt(ratingStr.substring(ratingStr.lastIndexOf('-') + 1));
    }
    const title = img?.attribs.alt;
    const found = findMovie(letterboxdId);

    const updatedObj = { title, letterboxdRating };

    if (TASTE_DEFAULT_STATUS !== null) {
      updatedObj.tasteStatus = !!TASTE_DEFAULT_STATUS;
    } else if (!found) {
      updatedObj.tasteStatus = false;
    }

    upsertMovie(letterboxdId, updatedObj);

    console.log(title, found ? "UPDATED" : "ADDED");
  });
};

(async () => {
  const res = await getLetterboxdPage({ page: 1 });
  handleLetterBoxdResponse(res);

  let pages = [];

  if (LETTERBOXD_MAX_PAGES > 1) {
    for (let i = 0; i < LETTERBOXD_MAX_PAGES - 1; i++) {
      pages.push(i + 2);
    }
  }

  const responses = await Promise.all(
    pages.map(pg => getLetterboxdPage({ page: pg }))
  );

  responses.forEach(handleLetterBoxdResponse);
})();
