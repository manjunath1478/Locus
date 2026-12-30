import {SharedPreview} from '@/components/power/StudyShare'
import { CinemaThemeBackdrop } from '@/components/theme/CinemaThemeBackdrop';
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { queryClient } from '@/lib/queryClient';
import { router } from '@/router';

export function App() {
  const token=new URLSearchParams(window.location.search).get('studyShare')
  if(token)return <SharedPreview token={token}/>
  return (
    <QueryClientProvider client={queryClient}>
      <CinemaThemeBackdrop />
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}

export default App;
