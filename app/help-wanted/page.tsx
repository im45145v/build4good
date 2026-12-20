import { redirect } from 'next/navigation';

// Old name for the global needs board.
export default function HelpWantedPage() {
  redirect('/needs');
}
