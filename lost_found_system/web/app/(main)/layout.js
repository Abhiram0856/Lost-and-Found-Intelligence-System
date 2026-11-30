import Nav from '@/components/Nav';

export default function MainLayout({ children }) {
  return (
    <>
      <Nav />
      <main>{children}</main>
      <footer>
        Lost and Found Intelligence System · Next.js + MySQL 8 (relational) + ChromaDB (vector) · DBMS mini project
      </footer>
    </>
  );
}
