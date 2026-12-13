import { RouterProvider } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { router } from "./app/router";
import { useAuthBootstrap } from "./hooks/useAuth";
import { CricketDecorations } from "./components/layout/CricketDecorations";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1 },
  },
});

const AuthBootstrap = ({ children }) => {
  useAuthBootstrap();
  return children;
};

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthBootstrap>
        <CricketDecorations />
        <RouterProvider router={router} />
      </AuthBootstrap>
    </QueryClientProvider>
  );
}

export default App;
