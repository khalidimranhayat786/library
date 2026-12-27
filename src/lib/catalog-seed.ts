import rows from "./catalog-books.json";

// Library catalogue imported from All_books_data.xlsx (English + Urdu sections, 5420 titles).
export const CATALOG_MARKER = "Library catalogue imported from All_books_data.xlsx";

export type CatalogBook = {
  code: string; title: string; author: string; category: string; publisher: string;
  shelf: string; totalCopies: number; description: string;
};

export const catalogBooks: CatalogBook[] = (rows as [string, string, string, string, string, string, number, string][]).map(
  ([code, title, author, category, publisher, shelf, totalCopies, description]) => ({ code, title, author, category, publisher, shelf, totalCopies, description }),
);
