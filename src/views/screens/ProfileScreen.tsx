import { useAuth } from '../../controllers/AuthProvider';

export function ProfileScreen() {
    const { user } = useAuth();

    return (
        <main className="px-6 py-6 pb-10">
            <div className="max-w-7xl mx-auto">
                <h1 className="text-3xl font-semibold mb-6">Profile</h1>

                <div className="space-y-4 rounded-lg border p-6">
                    <div>
                        <p className="text-sm text-muted-foreground">Username</p>
                        <p>{user?.name}</p>
                    </div>

                    <div>
                        <p className="text-sm text-muted-foreground">Email</p>
                        <p>{user?.email}</p>
                    </div>
                </div>
            </div>
        </main>
    );
}